-- Zeitgesteuerte Links und Statistik (Migration 20261227120000_links_zeitplan_statistik.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/links_zeitplan_statistik.sql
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
-- darf mehrfach laufen
\i supabase/migrations/20261227120000_links_zeitplan_statistik.sql

insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.profiles(id, is_premium) values ('00000000-0000-0000-0000-000000000001', false), ('00000000-0000-0000-0000-000000000002', true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001','nico','Nico'),('00000000-0000-0000-0000-000000000002','paid','Paid');

-- Zeitplan speichern und filtern
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.save_my_links(jsonb_build_array(
  jsonb_build_object('title','Jetzt','url','https://a.example'),
  jsonb_build_object('title','Später','url','https://b.example','from', (now() + interval '1 day')::text),
  jsonb_build_object('title','Vorbei','url','https://c.example','until', (now() - interval '1 hour')::text, 'from', (now() - interval '2 hours')::text),
  jsonb_build_object('title','Kaputt','url','https://d.example','from','kein datum')));
do $$ declare v jsonb; begin
  v := public.get_my_links();
  if jsonb_array_length(v) <> 4 then raise exception 'save failed: %', v; end if;
  if v->1->>'from' is null or v->3->>'from' is not null then raise exception 'from not stored/ignored: %', v; end if;
  if v->0->'clicks' is null or (v->0->>'clicks')::int <> 0 then raise exception 'free user must see clicks now: %', v; end if;
end $$;
do $$ begin
  perform public.save_my_links(jsonb_build_array(jsonb_build_object('title','X','url','https://x.example','from', now()::text,'until',(now() - interval '1 day')::text)));
  raise exception 'until before from must fail';
exception when sqlstate '22023' then null; end $$;

reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;
do $$ declare v jsonb; begin
  v := public.get_public_card('nico');
  if jsonb_array_length(v->'links') <> 2 then raise exception 'public card must show only open windows (Jetzt, Kaputt): %', v->'links'; end if;
  if v->'links'->0->>'title' <> 'Jetzt' then raise exception 'wrong order: %', v->'links'; end if;
end $$;

-- Ereignisse zählen
select public.track_card_event('nico', 'view', null, 'www.Google.com', 'mobil', 'DE');
select pg_sleep(1.1);
select public.track_card_event('nico', 'view', null, 'javascript:alert(1)', 'toaster', 'germany');
reset role;
do $$ declare v_id uuid; begin select id into v_id from public.profile_links where title = 'Jetzt'; perform set_config('t.link', v_id::text, false); end $$;
do $$ declare v_id uuid; begin select id into v_id from public.profile_links where title = 'Später'; perform set_config('t.later', v_id::text, false); end $$;
set role anon;
select public.track_card_event('nico', 'click', current_setting('t.link')::uuid, 'instagram.com', 'desktop', 'AT');
select public.track_card_event('nico', 'click', current_setting('t.later')::uuid, 'instagram.com', 'desktop', 'AT');
select public.track_card_event('nico', 'bogus', null, '', '', '');
select public.track_card_event('gibtsnicht', 'view', null, '', '', '');
reset role;
do $$ declare v_views bigint; v_rows int; begin
  select page_views into v_views from public.waitlist_cards where handle = 'nico';
  if v_views <> 2 then raise exception 'page_views expected 2, got %', v_views; end if;
  select count(*) into v_rows from public.card_stats_daily where val = 'google.com' and dim = 'ref';
  if v_rows <> 1 then raise exception 'www. not stripped / ref missing'; end if;
  if not exists (select 1 from public.card_stats_daily where dim = 'ref' and val = 'direkt') then raise exception 'bad ref must become direkt'; end if;
  if not exists (select 1 from public.card_stats_daily where dim = 'device' and val = 'andere') then raise exception 'bad device must become andere'; end if;
  if not exists (select 1 from public.card_stats_daily where dim = 'country' and val = '??') then raise exception 'bad country must become ??'; end if;
  if (select clicks from public.profile_links where title = 'Später') <> 0 then raise exception 'scheduled link must not count yet'; end if;
end $$;

-- Eigener Aufruf zählt nicht
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select pg_sleep(1.1);
select public.track_card_event('nico', 'view', null, '', 'desktop', 'DE');
reset role;
do $$ begin
  if (select page_views from public.waitlist_cards where handle = 'nico') <> 2 then raise exception 'own view must not count'; end if;
end $$;

-- Auswertung: Free ohne Details, höchstens 7 Tage
set role authenticated;
do $$ declare v jsonb; begin
  v := public.get_my_card_stats(90);
  if (v->>'days')::int <> 7 or (v->>'detail')::boolean then raise exception 'free must be limited to 7 days, no detail: %', v; end if;
  if (v->'totals'->>'views')::int <> 2 or (v->'totals'->>'clicks')::int <> 1 then raise exception 'totals wrong: %', v->'totals'; end if;
  if jsonb_array_length(v->'series') <> 7 then raise exception 'series must have 7 days'; end if;
  if v->'referrers' <> 'null'::jsonb then raise exception 'free must not see referrers'; end if;
  if (v->'links'->0->>'clicks')::int <> 1 then raise exception 'link clicks wrong: %', v->'links'; end if;
end $$;
-- Paid mit Details
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  v := public.get_my_card_stats(90);
  if (v->>'days')::int <> 90 or not (v->>'detail')::boolean then raise exception 'paid must get 90 days with detail: %', v; end if;
  if jsonb_typeof(v->'countries') <> 'array' then raise exception 'paid must see countries'; end if;
end $$;
-- Fremde Konten nicht über service_card_stats
do $$ begin
  perform public.service_card_stats('00000000-0000-0000-0000-000000000001', 7);
  raise exception 'service_card_stats must be refused for authenticated';
exception when insufficient_privilege then null; end $$;
reset role;
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ declare v jsonb; begin
  v := public.service_card_stats('00000000-0000-0000-0000-000000000001', 30);
  if (v->'totals'->>'views')::int <> 2 then raise exception 'service stats wrong: %', v; end if;
end $$;
reset role;
-- Tabelle nicht direkt lesbar
set role anon;
do $$ begin
  perform 1 from public.card_stats_daily;
  raise exception 'anon must not read card_stats_daily';
exception when insufficient_privilege then null; end $$;
reset role;

\echo 'PASS: links_zeitplan_statistik'
