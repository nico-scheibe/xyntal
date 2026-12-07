-- Links und Statistik für den Claude-Connector (Migration 20261230120000_mcp_karte_links.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/mcp_karte_links.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs wie in Supabase
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table public.profiles(id uuid primary key, is_premium boolean default false, is_admin boolean default false, is_verified boolean default false,
  is_beta_tester boolean default false, is_creator boolean default false, banned boolean default false, banned_until timestamptz, headline text, about text,
  offer text, seek text, linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '');
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid, handle text, name text, role text, level text,
  skills text[] default '{}', hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, page jsonb,
  page_views bigint default 0, page_viewed_at timestamptz, is_public boolean default true);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.card_contact_hidden(uuid) returns boolean language sql stable as $$ select false $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
\i supabase/migrations/20261107250000_link_page.sql
create or replace function public.link_limit(p_user uuid) returns int language sql stable as $$ select 5 $$;
\i supabase/migrations/20261227120000_links_zeitplan_statistik.sql

\i supabase/migrations/20261230120000_mcp_karte_links.sql

insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
insert into public.profiles(id) values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
insert into public.waitlist_cards(user_id, handle, name) values ('11111111-1111-1111-1111-111111111111', 'anna', 'Anna');

do $$
declare v jsonb; ok boolean;
begin
  -- ohne Service-Rolle: abgelehnt
  begin perform public.service_member_links('11111111-1111-1111-1111-111111111111'); ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ohne Service-Rolle abgelehnt';

  perform set_config('request.jwt.claim.role', 'service_role', true);
  v := public.service_member_save_links('11111111-1111-1111-1111-111111111111',
        '[{"title":"Portfolio","url":"https://anna.dev"},{"title":"Shop","url":"https://shop.example","from":"2030-01-01T00:00:00Z"}]');
  assert jsonb_array_length(v) = 2, 'zwei Links gespeichert';
  assert (select count(*) from public.profile_links where user_id = '11111111-1111-1111-1111-111111111111') = 2, 'beim richtigen Mitglied';
  assert (select count(*) from public.profile_links where user_id = '22222222-2222-2222-2222-222222222222') = 0, 'nicht bei anderen';
  -- Identität des Aufrufers ist wieder da
  assert auth.role() = 'service_role', 'Rolle wiederhergestellt';
  assert auth.uid() is null, 'keine geliehene Identität übrig';
  v := public.service_member_links('11111111-1111-1111-1111-111111111111');
  assert v->0->>'title' = 'Portfolio' and v->1->>'from' is not null, 'Links mit Zeitfenster lesbar';
  v := public.service_member_links('22222222-2222-2222-2222-222222222222');
  assert jsonb_array_length(v) = 0, 'andere Liste leer';
  -- Grenze aus save_my_links gilt (Test-Grenze 5)
  begin
    perform public.service_member_save_links('11111111-1111-1111-1111-111111111111',
      '[{"title":"1","url":"https://a.de"},{"title":"2","url":"https://a.de"},{"title":"3","url":"https://a.de"},{"title":"4","url":"https://a.de"},{"title":"5","url":"https://a.de"},{"title":"6","url":"https://a.de"}]');
    ok := false;
  exception when program_limit_exceeded then ok := true; end;
  assert ok, 'Grenze gilt';
  v := public.service_member_card_stats('11111111-1111-1111-1111-111111111111', 7);
  assert v ? 'views' or v ? 'totals' or v is not null, 'Statistik kommt';
  assert auth.role() = 'service_role', 'Rolle nach Statistik wiederhergestellt';
end $$;

\echo PASS: mcp_karte_links
