-- Creator-Abzeichen (Migration 20261209130000_creator_abzeichen.sql): is_creator aus profiles.plan,
-- öffentlich nur über get_member_cards() / get_public_card(), der Tarif selbst bleibt verborgen.
-- Ausschließlich separate leere lokale DB.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/creator_abzeichen.sql
--
-- Nachgebaut, nicht Teil der Migration: profiles mit den Spaltenrechten aus 20261202120000 (anon) und
-- 20261203120000 (authenticated, gekürzt), die Helfer ban_active, age_ok, card_contact_hidden (immer
-- false, wie für Erwachsene) und get_my_profile wie in 20261203120000 (ohne 2FA-Prüfung).
\set ON_ERROR_STOP on
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table public.profiles(id uuid primary key, name text default '', headline text, about text, offer text, seek text,
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '',
  status text default 'approved', created_at timestamptz default now(), is_public boolean default true,
  is_premium boolean default false, is_admin boolean default false, is_verified boolean default false,
  is_beta_tester boolean default false, banned boolean default false, banned_until timestamptz,
  plan text not null default 'Free');
-- Spaltenrechte wie auf der laufenden Datenbank
grant select (id, name, headline, avatar_path, banner_path, status, created_at) on public.profiles to anon;
grant select (id, name, headline, about, offer, seek, linkedin, instagram, website, avatar_path, banner_path,
  is_public, status, created_at, is_verified) on public.profiles to authenticated;
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid, handle text, name text, role text, level text,
  skills text[] default '{}', hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb,
  page jsonb, page_views int default 0, is_public boolean default true, created_at timestamptz default now());
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text,
  position int default 0, active boolean default true, created_at timestamptz default now());
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.age_ok(p_id uuid) returns boolean language sql stable as $$ select true $$;
create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;

-- 1 Creator, 2 Ultra, 3 Free, 4 Creator und Admin
insert into public.profiles(id, plan, is_premium, is_admin) values
  ('00000000-0000-0000-0000-000000000001', 'Creator', true, false),
  ('00000000-0000-0000-0000-000000000002', 'Ultra', true, false),
  ('00000000-0000-0000-0000-000000000003', 'Free', false, false),
  ('00000000-0000-0000-0000-000000000004', 'Creator', true, true);
insert into public.waitlist_cards(user_id, handle, name) values
  ('00000000-0000-0000-0000-000000000001', 'kreativ', 'Kreativ'),
  ('00000000-0000-0000-0000-000000000002', 'ultra', 'Ultra'),
  ('00000000-0000-0000-0000-000000000003', 'frei', 'Frei'),
  ('00000000-0000-0000-0000-000000000004', 'chef', 'Chef');

\i supabase/migrations/20261209130000_creator_abzeichen.sql
\i supabase/migrations/20261209130000_creator_abzeichen.sql

-- get_my_profile wie in 20261203120000 (dort zusätzlich mfa_ok); erst nach der neuen Spalte angelegt,
-- damit auch geprüft ist, dass setof profiles sie mitliefert
create function public.get_my_profile() returns setof public.profiles language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = auth.uid();
$$;
revoke execute on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;

create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FEHLER: %', msg; end if; end $$;

-- Spalte: true genau bei plan = 'Creator', folgt dem Tarif, lässt sich nicht schreiben
do $$ begin
  perform pg_temp.check((select string_agg(plan, ',' order by plan) from public.profiles where is_creator) = 'Creator,Creator', 'is_creator nur bei Creator');
  perform pg_temp.check(not exists (select 1 from public.profiles where is_creator is null), 'is_creator nie null');
  update public.profiles set plan = 'Creator' where id = '00000000-0000-0000-0000-000000000002';
  perform pg_temp.check((select is_creator from public.profiles where id = '00000000-0000-0000-0000-000000000002'), 'Tarif auf Creator: is_creator folgt');
  update public.profiles set plan = 'Ultra' where id = '00000000-0000-0000-0000-000000000002';
  perform pg_temp.check(not (select is_creator from public.profiles where id = '00000000-0000-0000-0000-000000000002'), 'Tarif zurück: is_creator folgt');
  begin
    update public.profiles set is_creator = true where id = '00000000-0000-0000-0000-000000000003';
    raise exception 'is_creator ließ sich schreiben';
  exception when generated_always then null;
  end;
end $$;

-- Ohne Login: is_creator auf der Karte, der Tarif nirgends; direkt lesbar ist keins von beiden
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare m jsonb; c jsonb; begin
  c := public.get_public_card('kreativ');
  perform pg_temp.check((c->'is_creator')::text = 'true', 'get_public_card kreativ: ' || c::text);
  perform pg_temp.check((public.get_public_card('ultra')->'is_creator')::text = 'false', 'get_public_card ultra');
  perform pg_temp.check((public.get_public_card('frei')->'is_creator')::text = 'false', 'get_public_card frei');
  perform pg_temp.check((public.get_public_card('chef')->'is_creator')::text = 'true'
                        and (public.get_public_card('chef')->'is_admin')::text = 'true', 'Admin mit Creator');
  m := public.get_member_cards();
  perform pg_temp.check((select string_agg(e->>'handle', ',' order by e->>'handle') from jsonb_array_elements(m) e
                          where (e->'is_creator')::text = 'true') = 'chef,kreativ', 'get_member_cards: ' || m::text);
  perform pg_temp.check(not exists (select 1 from jsonb_array_elements(m) e where not e ? 'is_creator'), 'jede Karte hat is_creator');
  perform pg_temp.check(m::text !~ '"plan"' and c::text !~ '"plan"' and m::text !~ 'Creator"' and c::text !~ 'Ultra', 'Tarif in der Karte sichtbar');
  begin perform plan from public.profiles; raise exception 'anon liest plan';
  exception when insufficient_privilege then null; end;
  begin perform is_creator from public.profiles; raise exception 'anon liest is_creator direkt (nur über die Karte gedacht)';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Angemeldet: dasselbe auf der Karte; die eigene Zeile über get_my_profile() mit is_creator
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare r record; begin
  perform pg_temp.check((public.get_public_card('kreativ')->'is_creator')::text = 'true', 'eingeloggt get_public_card');
  select * into r from public.get_my_profile();
  perform pg_temp.check(r.is_creator, 'get_my_profile liefert is_creator');
  begin perform plan from public.profiles; raise exception 'authenticated liest plan';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo 'creator_abzeichen: alle Prüfungen bestanden'
