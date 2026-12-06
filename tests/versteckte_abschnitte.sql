-- Versteckte Baukasten-Abschnitte (Migration 20261228120000_versteckte_abschnitte.sql). Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/versteckte_abschnitte.sql
\set ON_ERROR_STOP on

-- Rollen wie in Supabase
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs: auth, Profile, Karten, Links und die Hilfsfunktionen, die get_public_card() aufruft
create schema auth;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table public.profiles(id uuid primary key, is_premium boolean default false, is_admin boolean default false, is_verified boolean default false,
  is_beta_tester boolean default false, banned boolean default false, banned_until timestamptz, headline text, about text, offer text, seek text,
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '');
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid unique, handle text, name text, role text, level text, skills text[] default '{}',
  hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, is_public boolean default true,
  page jsonb, page_draft jsonb, page_views bigint not null default 0);
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text, position int,
  active boolean default true, created_at timestamptz default now(), visible_from timestamptz, visible_until timestamptz);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;
create function public.link_window_open(p_from timestamptz, p_until timestamptz) returns boolean language sql stable set search_path = '' as $$
  select (p_from is null or p_from <= now()) and (p_until is null or now() < p_until) $$;

-- Testkonten: 1 Baukasten-Seite mit versteckten Abschnitten, 2 freie Seite (Version 1), 3 ohne Seite, 4 alles versteckt, 9 Besucher
insert into auth.users values
  ('00000000-0000-0000-0000-000000000001', 'bau@x.de'), ('00000000-0000-0000-0000-000000000002', 'frei@x.de'),
  ('00000000-0000-0000-0000-000000000003', 'leer@x.de'), ('00000000-0000-0000-0000-000000000004', 'weg@x.de'),
  ('00000000-0000-0000-0000-000000000009', 'gast@x.de');
insert into public.profiles(id) values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'), ('00000000-0000-0000-0000-000000000004'), ('00000000-0000-0000-0000-000000000009');
insert into public.waitlist_cards(user_id, handle, name, page, page_draft, page_views) values
  ('00000000-0000-0000-0000-000000000001', 'bau', 'Bau', $j${"v":2,"theme":{"preset":"paper"},"css":"",
    "sections":[{"id":"hero1234","type":"hero","hidden":false,"props":{"title":"Hallo"}},
                {"id":"geheim01","type":"text","hidden":true,"props":{"text":"GEHEIM-1"}},
                {"id":"text1234","type":"text","props":{"text":"sichtbar"}},
                {"id":"geheim02","type":"cta","hidden":true,"props":{"title":"GEHEIM-2"}},
                {"id":"cta12345","type":"cta","hidden":"true","props":{"title":"Text statt Wahrheitswert"}}]}$j$,
   '{"v":2,"sections":[{"id":"entwurf1","type":"text","props":{"text":"ENTWURF"}}]}', 42),
  ('00000000-0000-0000-0000-000000000002', 'frei', 'Frei', '{"items":[{"type":"counter","text":"Aufrufe","hidden":true}]}', null, 7),
  ('00000000-0000-0000-0000-000000000003', 'leer', 'Leer', null, null, 3),
  ('00000000-0000-0000-0000-000000000004', 'weg', 'Weg', '{"v":2,"theme":{},"sections":[{"id":"geheim03","type":"text","hidden":true,"props":{"text":"GEHEIM-3"}}]}', null, 1);

-- Die Migration zweimal ausführen (darf mehrfach laufen)
\i supabase/migrations/20261228120000_versteckte_abschnitte.sql
\i supabase/migrations/20261228120000_versteckte_abschnitte.sql

-- Prüfung für Besucher: keine versteckten Abschnitte, Reihenfolge erhalten, Entwurf nie dabei
create schema xtest;
grant usage on schema xtest to anon, authenticated;
create function xtest.check_visitor(p_who text) returns void language plpgsql as $$
declare v jsonb;
begin
  v := public.get_public_card('bau');
  if v::text like '%GEHEIM%' then raise exception '%: versteckter Abschnitt sichtbar: %', p_who, v->'page'; end if;
  if v::text like '%ENTWURF%' then raise exception '%: Entwurf sichtbar', p_who; end if;
  if (select jsonb_agg(s->>'id') from jsonb_array_elements(v->'page'->'sections') s) <> '["hero1234","text1234","cta12345"]'::jsonb then
    raise exception '%: falsche Abschnitte/Reihenfolge: %', p_who, v->'page'->'sections'; end if;
  if v->'page'->'theme' <> '{"preset":"paper"}'::jsonb or v->'page'->>'v' <> '2' or v->'page'->>'css' <> '' then
    raise exception '%: übrige Seitenfelder verändert: %', p_who, v->'page'; end if;
  if v->>'name' <> 'Bau' or v->'links' <> '[]'::jsonb then raise exception '%: übrige Felder verändert: %', p_who, v; end if;
  -- 'views' bleibt vorerst für alle (Element „Aufrufe“ der freien Seite)
  if (v->>'views')::int <> 42 then raise exception '%: views fehlt: %', p_who, v->'views'; end if;

  v := public.get_public_card('weg');
  if v->'page' <> '{"v":2,"theme":{},"sections":[]}'::jsonb then raise exception '%: alles versteckt, erwartet leere Liste: %', p_who, v->'page'; end if;

  v := public.get_public_card('frei');
  if v->'page' <> '{"items":[{"type":"counter","text":"Aufrufe","hidden":true}]}'::jsonb then raise exception '%: freie Seite verändert: %', p_who, v->'page'; end if;

  v := public.get_public_card('leer');
  if v->'page' <> 'null'::jsonb or v->>'name' <> 'Leer' then raise exception '%: Karte ohne Seite falsch: %', p_who, v; end if;
end $$;
grant execute on function xtest.check_visitor(text) to anon, authenticated;

-- 1) Gast (anon)
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select xtest.check_visitor('anon');
reset role;

-- 2) Angemeldeter fremder Nutzer
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000009', false);
select xtest.check_visitor('fremd');
-- auch ein anderer Seitenbesitzer sieht die versteckten Abschnitte von 'bau' nicht
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select xtest.check_visitor('andere Seite');
reset role;

-- 3) Besitzer bekommt alles unverändert
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ declare v jsonb := public.get_public_card('bau');
begin
  if (select jsonb_agg(s->>'id') from jsonb_array_elements(v->'page'->'sections') s) <> '["hero1234","geheim01","text1234","geheim02","cta12345"]'::jsonb
     or v->'page'->'sections'->1->'props'->>'text' <> 'GEHEIM-1' or v->'page'->'sections'->3->>'hidden' <> 'true' then
    raise exception 'Besitzer: Seite verändert: %', v->'page'; end if;
  if (v->>'views')::int <> 42 then raise exception 'Besitzer: views fehlt'; end if;
  if v::text like '%ENTWURF%' then raise exception 'Besitzer: Entwurf in der öffentlichen Karte'; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
do $$ begin
  if jsonb_array_length(public.get_public_card('weg')->'page'->'sections') <> 1 then raise exception 'Besitzer: versteckter Abschnitt fehlt'; end if;
end $$;
reset role;

-- 4) Rechte wie bisher: anon und authenticated dürfen, public nicht
do $$ begin
  if not has_function_privilege('anon', 'public.get_public_card(text)', 'execute') then raise exception 'anon darf nicht'; end if;
  if not has_function_privilege('authenticated', 'public.get_public_card(text)', 'execute') then raise exception 'authenticated darf nicht'; end if;
  if (select prosecdef from pg_proc where oid = 'public.get_public_card(text)'::regprocedure) is not true then raise exception 'nicht security definer'; end if;
end $$;

select 'versteckte_abschnitte: alle Prüfungen bestanden' as ergebnis;
