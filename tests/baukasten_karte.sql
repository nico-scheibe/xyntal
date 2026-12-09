-- Abschnitt „Karte“ (Migration 20270105120000_baukasten_karte.sql). Aufbau wie tests/baukasten_knoepfe.sql.
-- Nur in einer separaten leeren lokalen Datenbank ausführen: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/baukasten_karte.sql
-- Start aus dem Projektordner (psql liest die Migrationen relativ dazu).
\set ON_ERROR_STOP on

-- Rollen wie in Supabase
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs (wie tests/custom_page.sql): auth, storage, Profile, Karten, Inhaltsfilter, 2FA
create schema auth;
create schema storage;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth, storage to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id bigint generated always as identity, bucket_id text,name text,metadata jsonb);
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to anon,authenticated;
grant usage on sequence storage.objects_id_seq to anon,authenticated;
create table public.profiles(id uuid primary key, is_premium boolean default false, is_admin boolean default false, is_verified boolean default false,
  is_beta_tester boolean default false, banned boolean default false, banned_until timestamptz, headline text, about text, offer text, seek text,
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '', created_at timestamptz not null default now());
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid unique, handle text, name text, role text, level text, skills text[] default '{}',
  hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, is_public boolean default true);
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text, position int, active boolean default true,
  created_at timestamptz default now(), visible_from timestamptz, visible_until timestamptz);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
-- 2FA: in dieser Testumgebung immer erfüllt (die echte Prüfung steht in 017_security.sql / 20261109120000_security_hardening.sql)
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
-- Inhaltsfilter (vereinfacht wie 20261028150000_content_safety.sql)
create function public.content_problem(p text) returns text language sql stable as $$ select case when lower(coalesce(p,'')) ~ 'arschloch' then 'beleidigung' end $$;

-- Dienstschlüssel (wie tests/app_seite_baukasten.sql)
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;
create function public.link_window_open(p_from timestamptz, p_until timestamptz) returns boolean language sql stable as $$ select true $$;

-- Vorgaben: Seite, Vorlagen, Versionen (Kette wie in tests/custom_page.sql)
\i supabase/migrations/20261108110000_custom_page.sql
\i supabase/migrations/20261108120000_page_blocks.sql
\i supabase/migrations/20261108130000_page_more_elements.sql
\i supabase/migrations/20261108140000_page_animations.sql
\i supabase/migrations/20261108150000_page_embed_own.sql
\i supabase/migrations/20261108160000_page_hover.sql
\i supabase/migrations/20261108170000_page_hover_spotlight.sql
\i supabase/migrations/20261108180000_page_hover_names.sql
\i supabase/migrations/20261108190000_page_extras.sql
\i supabase/migrations/20261108210000_page_pro.sql
\i supabase/migrations/20261108220000_page_media_admin.sql
\i supabase/migrations/20261108230000_page_media_server.sql
\i supabase/migrations/20261111120000_design_unlocks.sql

-- Testkonten: 1 Plus (mit Karte), 2 ohne Plus (mit Karte)
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'plus@x.de'), ('00000000-0000-0000-0000-000000000002', 'frei@x.de');
insert into public.profiles(id, is_premium) values ('00000000-0000-0000-0000-000000000001', true), ('00000000-0000-0000-0000-000000000002', false);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001', 'plus', 'Plus'), ('00000000-0000-0000-0000-000000000002', 'frei', 'Frei');

-- Die Migration zweimal ausführen (darf mehrfach laufen)
\i supabase/migrations/20261226120000_profil_baukasten.sql
\i supabase/migrations/20261226120000_profil_baukasten.sql

-- Hilfsfunktion: erwartet einen Fehler mit SQLSTATE und Textanfang (wie tests/design_unlocks.sql)
create schema xtest;
grant usage on schema xtest to anon, authenticated;
create function xtest.expect_fail(p_sql text, p_state text, p_msg text) returns void language plpgsql as $$
declare v_state text := null; v_err text := null;
begin
  begin
    execute p_sql;
  exception when others then
    v_state := sqlstate; v_err := sqlerrm;
  end;
  if v_err is null or v_state <> p_state or v_err not like (p_msg || '%') then
    raise exception 'erwarteter Fehler % (%) fehlt, erhalten: % (%) bei: %', p_msg, p_state, coalesce(v_err, 'kein Fehler'), v_state, p_sql;
  end if;
end $$;
grant execute on function xtest.expect_fail(text, text, text) to anon, authenticated;

-- Admin-Konto 3 (Konten 1 = Plus, 2 = ohne Plus)
insert into auth.users values ('00000000-0000-0000-0000-000000000003', 'admin@x.de');
insert into public.profiles(id, is_admin) values ('00000000-0000-0000-0000-000000000003', true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000003', 'admin', 'Admin');

-- Reihenfolge wie auf dem Server: #415, dann #403, dann die gemeinsame Prüfung (zweimal: darf mehrfach laufen)
\i supabase/migrations/20261231140000_versteckte_abschnitte.sql
\i supabase/migrations/20261231150000_baukasten_ausbau.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270103120000_baukasten_gemeinsam.sql
\i supabase/migrations/20270103120000_baukasten_gemeinsam.sql

\i supabase/migrations/20270104120000_baukasten_knoepfe.sql
\i supabase/migrations/20270104120000_baukasten_knoepfe.sql

-- App-Server-Wege (service_member_save_page*), die die Karten-Migration neu anlegt
\i supabase/migrations/20261230120000_mcp_karte_links.sql
\i supabase/migrations/20261231130000_app_seite_baukasten.sql

\i supabase/migrations/20270105120000_baukasten_karte.sql
\i supabase/migrations/20270105120000_baukasten_karte.sql

-- Gültig über den App-Server (service_member_save_page*): Stadt, genaue Adresse, ohne Ort (null), ohne Felder, Rand –
-- je eine Karte pro Seite; daneben Knöpfe wie vorher
select set_config('request.jwt.claim.role', 'service_role', false);
select public.service_member_save_page('00000000-0000-0000-0000-000000000002', x::jsonb) from unnest(array[
  $j${"v":2,"theme":{"preset":"xyntal"},"sections":[{"id":"karte002","type":"map","props":{"title":"","precision":"exact",
    "place":{"label":"Hauptstraße 5, 50667 Köln","lat":-33.9,"lng":-180,"city":"Köln","country":"Deutschland"}}}]}$j$,
  '{"v":2,"sections":[{"id":"karte003","type":"map","props":{"title":"","place":null,"precision":"city"}}]}',
  '{"v":2,"sections":[{"id":"karte004","type":"map","props":{}}]}',
  '{"v":2,"sections":[{"id":"karte005","type":"map","props":{"place":{"label":"Rand","lat":90,"lng":180}}}]}',
  $j${"v":2,"theme":{"preset":"xyntal"},"sections":[
  {"id":"karte001","type":"map","variant":"wide","props":{"title":"Wo du mich findest","precision":"city",
    "place":{"label":"Hamburg, Deutschland","lat":53.5511,"lng":9.9937,"city":"Hamburg","country":"Deutschland"}}},
  {"id":"knop0001","type":"buttons","props":{"items":[{"label":"a","url":"https://a.example.com"}]}}]}$j$]) x;
select public.service_member_save_page_draft('00000000-0000-0000-0000-000000000002',
  '{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}');
-- Höchstens eine Karte pro Seite (auch über den App-Server)
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"karte001","type":"map","props":{}},{"id":"karte002","type":"map","props":{}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.service_member_save_page_draft('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"karte001","type":"map","props":{"place":null}},{"id":"karte009","type":"map","props":{"place":null}}]}')$$, '22023', 'invalid section');
-- Fremde Rolle kommt nicht an den App-Server-Weg
select set_config('request.jwt.claim.role', 'authenticated', false);
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[]}')$$, '42501', 'service role only');
select set_config('request.jwt.claim.role', '', false);
-- Der Entwurf zählt gleich: Seite neu, Entwurf leer, dann den Entwurf vom App-Server wieder setzen
select set_config('request.jwt.claim.role', 'service_role', false);
select public.service_member_save_page_draft('00000000-0000-0000-0000-000000000002',
  '{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}');
select set_config('request.jwt.claim.role', '', false);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);

-- Nutzer-RPC: Karte unverändert übernehmen geht. Zuerst die Karte aus dem Entwurf (Berlin, vom App-Server ohne
-- title/precision gespeichert) in der Form des Website-Editors als Entwurf und dann veröffentlichen
select public.save_my_page_draft($j${"v":2,"sections":[{"id":"karte001","type":"map","variant":"wide","props":{"title":"","precision":"city",
  "place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}},{"id":"text0001","type":"text","props":{"text":"x"}}]}$j$);
select public.save_my_page($j${"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"x"}},
  {"id":"karte001","type":"map","props":{"place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}$j$);

-- Karte der veröffentlichten Seite (Hamburg, aus einer Version des App-Servers) verschoben, mit anderem Abschnitt davor, in der Form des Website-Editors
-- (fehlende Felder ergänzt, Abschnitts-Einstellungen wie hidden/bg dürfen sich ändern)
select public.save_my_page($j${"v":2,"theme":{"preset":"xyntal"},"sections":[
  {"id":"knop0001","type":"buttons","props":{"items":[{"label":"a","url":"https://a.example.com"}]}},
  {"id":"motto001","type":"motto","props":{"text":"Los"}},
  {"id":"karte001","type":"map","variant":"wide","hidden":false,"bg":"soft","pad":"m","align":"left","anim":"none","name":"",
    "props":{"title":"Wo du mich findest","place":{"label":"Hamburg, Deutschland","lat":53.5511,"lng":9.9937,"city":"Hamburg","country":"Deutschland"},"precision":"city"}}]}$j$);
-- Nutzer-RPC: Karte anlegen oder ändern geht nicht (Seite und Entwurf)
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"precision":"exact",
  "place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{
  "place":{"label":"Hauptstraße 1, Berlin","lat":52.5201,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"title":"Neu",
  "place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte777","type":"map","props":{
  "place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":2,"sections":[{"id":"karte888","type":"map","props":{"precision":"exact",
  "place":{"label":"Schulstraße 3, 20095 Hamburg","lat":53.55,"lng":10.0,"city":"Hamburg","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"precision":"exact",
  "place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
-- Fremde Karte (Konto 1 hat keine) lässt sich nicht übernehmen
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{
  "place":{"label":"Berlin","lat":52.52,"lng":13.405,"city":"Berlin","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
-- Löschen geht (Seite und Entwurf)
select public.save_my_page_draft('{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"ohne Karte"}}]}');
select public.save_my_page('{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"ohne Karte"}}]}');
reset role;
do $$ begin
  if exists (select 1 from public.waitlist_cards c, jsonb_array_elements(c.page->'sections') s
              where c.user_id = '00000000-0000-0000-0000-000000000002' and s->>'type' = 'map') then
    raise exception 'Karte nicht gelöscht';
  end if;
end $$;

-- Die Erlaubnis des App-Servers gilt nur während seines Aufrufs: danach in derselben Transaktion wieder gesperrt
begin;
select set_config('request.jwt.claim.role', 'service_role', true);
select public.service_member_save_page('00000000-0000-0000-0000-000000000002',
  '{"v":2,"sections":[{"id":"karte010","type":"map","props":{"place":{"label":"Bonn","lat":50.73,"lng":7.1,"city":"Bonn","country":"Deutschland"}}}]}');
select set_config('request.jwt.claim.role', '', true);
set local role authenticated;
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte010","type":"map","props":{"precision":"exact",
  "place":{"label":"Bonn","lat":50.73,"lng":7.1,"city":"Bonn","country":"Deutschland"}}}]}')$$, '42501', 'map only in app');
rollback;
-- Die Erlaubnis gilt nur für das genannte Mitglied
begin;
select set_config('xyntal.page_map_uid', '00000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte011","type":"map","props":{}}]}')$$, '42501', 'map only in app');
rollback;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
-- Ungültig: Bereich, Typen, Längen, Genauigkeit, Variante, fremde Schlüssel
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"x","lat":90.1,"lng":0}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"x","lat":0,"lng":-180.5}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"x","lat":"53.5","lng":9}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"x","lng":9}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"  ","lat":1,"lng":9}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"lat":1,"lng":9}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"x","lat":1,"lng":9,"street":"y"}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"x","lat":1,"lng":9,"city":5}}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":"Hamburg"}}]}')$$, '22023', 'invalid map place');
select xtest.expect_fail(format($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"place":{"label":"%s","lat":1,"lng":9}}}]}')$$, repeat('a', 201)), '22023', 'invalid map place');
select xtest.expect_fail(format($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"title":"%s"}}]}')$$, repeat('a', 81)), '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"precision":"street"}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"title":5}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","variant":"big","props":{}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"zoom":12}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{}},{"id":"karte002","type":"map","props":{}}]}')$$, '22023', 'invalid section');
-- Inhaltsfilter gilt auch für Ortsnamen und Überschrift
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"karte001","type":"map","props":{"title":"arschloch"}}]}')$$, 'P0001', 'XYNTAL_MODERATION');
-- Alles andere wie vorher
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","url":"javascript:alert(1)"}]}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"code0001","type":"code","props":{"html":"<b>x</b>"}}]}')$$, '42501', 'custom code needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"maps0001","type":"maps","props":{}}]}')$$, '22023', 'invalid section');

reset role;
select 'baukasten_karte: alle Tests bestanden' as ergebnis;
