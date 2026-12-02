-- Karten unter 18: Stadt und Social-Links nur mit Login (20261204120000_karten_kontakt_unter_18.sql).
-- Ausschließlich separate leere lokale DB.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/karten_kontakt_unter_18.sql
\set ON_ERROR_STOP on
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table public.profiles(id uuid primary key, status text default 'approved', created_at timestamptz default now(),
  is_premium boolean default false, is_admin boolean default false, is_verified boolean default false,
  is_beta_tester boolean default false, banned boolean default false, banned_until timestamptz, headline text, about text, offer text, seek text,
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '');
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid, handle text, name text, role text, level text,
  skills text[] default '{}', hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb,
  page jsonb, page_views int default 0, is_public boolean default true, created_at timestamptz default now());
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text,
  position int default 0, active boolean default true, created_at timestamptz default now());
create table public.member_birthdates(id uuid primary key, birthdate date not null);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.age_ok(p_id uuid) returns boolean language sql stable as $$
  select not exists (select 1 from public.member_birthdates b where b.id = p_id and b.birthdate > (current_date - interval '16 years')::date) $$;

\i supabase/migrations/20261204120000_karten_kontakt_unter_18.sql
\i supabase/migrations/20261204120000_karten_kontakt_unter_18.sql

-- 1 = 17 Jahre, 2 = 30 Jahre, 3 = ohne Geburtsdatum (Altkonto), 4 = genau 18 heute
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004');
insert into public.member_birthdates values
  ('00000000-0000-0000-0000-000000000001', (current_date - interval '17 years')::date),
  ('00000000-0000-0000-0000-000000000002', (current_date - interval '30 years')::date),
  ('00000000-0000-0000-0000-000000000004', (current_date - interval '18 years')::date);
insert into public.profiles(id, linkedin, instagram, website)
  select u.id, 'https://linkedin.com/in/x', 'https://instagram.com/x', 'https://x.de' from auth.users u;
insert into public.waitlist_cards(user_id, handle, name, city, link) values
  ('00000000-0000-0000-0000-000000000001','jung','Jung','Berlin','https://jung.de'),
  ('00000000-0000-0000-0000-000000000002','alt','Alt','Hamburg','https://alt.de'),
  ('00000000-0000-0000-0000-000000000003','ohne','Ohne','Köln','https://ohne.de'),
  ('00000000-0000-0000-0000-000000000004','achtzehn','Achtzehn','Bonn','https://achtzehn.de');
insert into public.profile_links(user_id, title, url) values ('00000000-0000-0000-0000-000000000001','Portfolio','https://jung.de/p');

create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FEHLER: %', msg; end if; end $$;

-- Ohne Login
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare c jsonb; m jsonb; x jsonb; begin
  c := public.get_public_card('jung');
  perform pg_temp.check(c->>'city' is null and c->>'link' is null, 'jung: city/link sichtbar ' || c::text);
  perform pg_temp.check(c->'profile'->>'linkedin' = '' and c->'profile'->>'instagram' = '' and c->'profile'->>'website' = '', 'jung: Social sichtbar');
  perform pg_temp.check(c->>'name' = 'Jung' and jsonb_array_length(c->'links') = 1, 'jung: Rest der Karte fehlt');
  foreach x in array array[public.get_public_card('alt'), public.get_public_card('ohne'), public.get_public_card('achtzehn')] loop
    perform pg_temp.check(x->>'city' is not null and x->>'link' is not null and x->'profile'->>'instagram' <> '', 'Erwachsene/Altkonto verborgen ' || x::text);
  end loop;
  m := public.get_member_cards();
  perform pg_temp.check(jsonb_array_length(m) = 4, 'member_cards Anzahl');
  perform pg_temp.check((select bool_and(case when e->>'handle' = 'jung' then e->>'city' is null and e->>'link' is null
                                             else e->>'city' is not null and e->>'link' is not null end)
                         from jsonb_array_elements(m) e), 'member_cards ' || m::text);
  begin perform public.card_contact_hidden('00000000-0000-0000-0000-000000000001'); raise exception 'Helfer für anon aufrufbar';
  exception when insufficient_privilege then null; end;
end $$;

-- Mit Login
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare c jsonb; begin
  c := public.get_public_card('jung');
  perform pg_temp.check(c->>'city' = 'Berlin' and c->>'link' = 'https://jung.de' and c->'profile'->>'instagram' = 'https://instagram.com/x', 'eingeloggt: verborgen ' || c::text);
  perform pg_temp.check((select e->>'city' from jsonb_array_elements(public.get_member_cards()) e where e->>'handle' = 'jung') = 'Berlin', 'eingeloggt member_cards');
  begin perform public.card_contact_hidden('00000000-0000-0000-0000-000000000001'); raise exception 'Helfer für authenticated aufrufbar';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'karten_kontakt_unter_18: alles grün'
