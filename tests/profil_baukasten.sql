-- Baukasten der Profilseite (Migration 20261226120000_profil_baukasten.sql). Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/profil_baukasten.sql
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
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '');
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid unique, handle text, name text, role text, level text, skills text[] default '{}',
  hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, is_public boolean default true);
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text, position int, active boolean default true, created_at timestamptz default now());
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
-- 2FA: in dieser Testumgebung immer erfüllt (die echte Prüfung steht in 017_security.sql / 20261109120000_security_hardening.sql)
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
-- Inhaltsfilter (vereinfacht wie 20261028150000_content_safety.sql)
create function public.content_problem(p text) returns text language sql stable as $$ select case when lower(coalesce(p,'')) ~ 'arschloch' then 'beleidigung' end $$;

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

-- 0) Rechte: die Prüfungen selbst sind nicht aufrufbar
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select xtest.expect_fail($$select public.page_check('{}', '00000000-0000-0000-0000-000000000002')$$, '42501', 'permission denied');
select xtest.expect_fail($$select public.page_check_v1('{}', '00000000-0000-0000-0000-000000000002')$$, '42501', 'permission denied');

-- 1) Freie Seite (Version 1) läuft wie bisher
select public.save_my_page('{"items":[{"type":"text","text":"Hallo"}]}');
select xtest.expect_fail($$select public.save_my_page('{"items":[{"type":"nope"}]}')$$, '22023', 'invalid item');

-- 2) Baukasten ohne Plus: Standard-Abschnitte, Theme, Showcase mit eigenem Bild
select public.save_my_page($j${"v":2,"theme":{"preset":"paper","accent":"#2f6f68","font":"serif"},"css":"",
  "sections":[{"id":"hero1234","type":"hero","variant":"split","hidden":false,"bg":"none","pad":"m","align":"left","anim":"none","name":"","props":{"kicker":"","title":"","text":"","facts":true,"cta":true}},
    {"id":"show1234","type":"showcase","variant":"grid","bg":"surface","pad":"l","align":"left","anim":"up","name":"projekte",
     "props":{"title":"Projekte","items":[{"title":"Xyntal","text":"","url":"https://xyntal.com","src":"00000000-0000-0000-0000-000000000002/11111111-1111-1111-1111-111111111111.webp"}]}},
    {"id":"cta12345","type":"cta","variant":"banner","props":{"title":"Schreib mir","action":"url","url":"https://example.com"}}]}$j$);
reset role;
do $$ begin
  if (select page->>'v' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') <> '2' then raise exception 'Baukasten-Seite nicht gespeichert'; end if;
  if (select count(*) from public.page_versions where user_id = '00000000-0000-0000-0000-000000000002') <> 2 then raise exception 'Versionen fehlen'; end if;
end $$;
set role authenticated;
select public.save_my_page_draft('{"v":2,"theme":{},"sections":[]}');

-- 3) Ohne Plus: kein eigenes CSS, kein eigener Code
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[],"css":".x{color:red}"}')$$, '42501', 'custom css needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"code1234","type":"code","props":{"html":"<b>x</b>"}}]}')$$, '42501', 'custom code needs plus');

-- 4) Ungültiges wird abgelehnt
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[],"extra":1}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":{}}')$$, '22023', 'invalid section list');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"accent":"red"},"sections":[]}')$$, '22023', 'invalid theme');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"preset":"x;y"},"sections":[]}')$$, '22023', 'invalid theme');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"evil":"1"},"sections":[]}')$$, '22023', 'invalid theme');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"script"}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"A","type":"text"}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text"},{"id":"abcd1234","type":"text"}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text","onclick":"x"}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text","name":"Bad Name"}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text","bg":"url(x)"}]}')$$, '22023', 'invalid section');
select xtest.expect_fail(format('select public.save_my_page(%L)', jsonb_build_object('v', 2, 'sections', jsonb_build_array(jsonb_build_object('id', 'abcd1234', 'type', 'text', 'props', jsonb_build_object('text', repeat('a', 2001)))))), '22023', 'invalid section');
-- Bild aus fremdem Ordner, Link ohne https
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"showcase","props":{"items":[{"src":"00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.webp"}]}}]}')$$, '22023', 'invalid image');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"showcase","props":{"items":[{"url":"javascript:alert(1)"}]}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"cta","props":{"url":"javascript:alert(1)"}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"stats","props":{"items":[{},{},{},{},{},{},{}]}}]}')$$, '22023', 'invalid section');
-- Video nur als eigenes Projekt
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"embed","props":{"provider":"youtube","eid":"dQw4w9WgXcQ"}}]}')$$, '22023', 'embed not confirmed');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"embed","props":{"provider":"evil","eid":"x","own":true}}]}')$$, '22023', 'invalid embed');
select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"embed","props":{"provider":"youtube","eid":"dQw4w9WgXcQ","own":true}}]}');
-- Freie Fläche: geprüft wie die freie Seite, nur eine
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"canvas","props":{"page":{"items":[{"type":"nope"}]}}}]}')$$, '22023', 'invalid item');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"canvas","props":{"page":{"items":[]}}},{"id":"abcd1235","type":"canvas","props":{"page":{"items":[]}}}]}')$$, '22023', 'invalid section');
select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"canvas","props":{"page":{"items":[{"type":"text","text":"Alt"}]}}},{"id":"abcd1235","type":"about"}]}');
-- Inhaltsfilter über alle Texte, auch in Listen
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"faq","props":{"items":[{"q":"Wer?","a":"Du Arschloch"}]}}]}')$$, 'P0001', 'XYNTAL_MODERATION:beleidigung');
-- Vorlagen-Galerie teilt keine Baukasten-Seiten
select xtest.expect_fail($$select public.share_page_template('Baukasten', '{"v":2,"sections":[]}')$$, '22023', 'template must be a free page');

-- 5) Mit Plus: eigenes CSS und bis zu drei Widgets
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.save_my_page($j${"v":2,"css":".xp-s-hero .xp-h1 { color: var(--xp-accent); }","sections":[{"id":"code1234","type":"code","props":{"title":"","html":"<script>document.body.textContent='hi'</script>"}}]}$j$);
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[],"css":"@import \"https://evil.example/x.css\";"}')$$, '22023', 'invalid css');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[],"css":"a[value^=a]{background:URL (https://evil.example/a)}"}')$$, '22023', 'invalid css');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[],"css":"</style><script>"}')$$, '22023', 'invalid css');
select xtest.expect_fail(format('select public.save_my_page(%L)', jsonb_build_object('v', 2, 'sections', '[]'::jsonb, 'css', repeat('a', 12001))), '22023', 'invalid css');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"code0001","type":"code","props":{"html":"a"}},{"id":"code0002","type":"code","props":{"html":"a"}},{"id":"code0003","type":"code","props":{"html":"a"}},{"id":"code0004","type":"code","props":{"html":"a"}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail(format('select public.save_my_page(%L)', jsonb_build_object('v', 2, 'sections', jsonb_build_array(jsonb_build_object('id', 'code1234', 'type', 'code', 'props', jsonb_build_object('html', repeat('a', 16001)))))), '22023', 'invalid section');

reset role;

-- 6) Baukasten an der Zahl v erkennen (Migration 20261231130000_versteckte_abschnitte.sql)
-- Stubs für das, was get_public_card() in derselben Migration braucht
create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;
create function public.link_window_open(p_from timestamptz, p_until timestamptz) returns boolean language sql stable as $$ select true $$;
alter table public.profile_links add column visible_from timestamptz, add column visible_until timestamptz;
\i supabase/migrations/20261231130000_versteckte_abschnitte.sql
\i supabase/migrations/20261231130000_versteckte_abschnitte.sql
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
-- "v": 2.0 ist ein Baukasten und wird voll geprüft: eigenes CSS ohne Plus, Abschnitt-Grenzen
select xtest.expect_fail($$select public.save_my_page('{"v":2.0,"sections":[],"css":".x{color:red}"}')$$, '42501', 'custom css needs plus');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":2.0,"sections":[],"css":".x{color:red}"}')$$, '42501', 'custom css needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2.0,"sections":[{"id":"abcd1234","type":"script"}]}')$$, '22023', 'invalid section');
select public.save_my_page('{"v":2.0,"sections":[{"id":"abcd1234","type":"text","props":{"text":"Hallo"}}]}');
-- v als Text, null oder andere Zahl → ungültig
select xtest.expect_fail($$select public.save_my_page('{"v":"2","sections":[],"css":".x{color:red}"}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":"2.0","sections":[]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":"1","items":[]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":null,"items":[]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":3,"items":[]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":2.5,"sections":[]}')$$, '22023', 'invalid page');
-- Keine Baukasten-Seite mit Baukasten-Schlüsseln → ungültig
select xtest.expect_fail($$select public.save_my_page('{"items":[],"sections":[{"id":"abcd1234","type":"text"}]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page('{"v":1,"items":[],"css":".x{color:red}"}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":1,"items":[],"theme":{}}')$$, '22023', 'invalid page');
-- Freie Seiten gehen weiter: mit "v": 1 (auch 1.0) und ohne v
select public.save_my_page('{"v":1,"items":[{"type":"text","text":"Hallo"}]}');
select public.save_my_page('{"v":1.0,"items":[{"type":"text","text":"Hallo"}]}');
select public.save_my_page('{"items":[{"type":"text","text":"Hallo"}]}');
select public.save_my_page_draft('{"v":1,"items":[]}');
-- Freie Fläche im Baukasten: nur freie Seite (v fehlt oder 1), keine Baukasten-Schlüssel
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"canvas","props":{"page":{"v":2.0,"sections":[]}}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"canvas","props":{"page":{"items":[],"css":"x"}}}]}')$$, '22023', 'invalid section');
select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"canvas","props":{"page":{"v":1,"items":[{"type":"text","text":"Alt"}]}}}]}');
-- Öffentliche Karte: versteckte Abschnitte einer 2.0-Seite gehen nicht an Besucher
select public.save_my_page('{"v":2.0,"sections":[{"id":"abcd1234","type":"text","props":{"text":"sichtbar"}},{"id":"abcd1235","type":"text","hidden":true,"props":{"text":"GEHEIM"}}]}');
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare v jsonb := public.get_public_card('frei');
begin
  if v::text like '%GEHEIM%' or jsonb_array_length(v->'page'->'sections') <> 1 then raise exception 'v 2.0: versteckter Abschnitt sichtbar: %', v->'page'; end if;
end $$;
reset role;

select 'profil_baukasten: alle Tests bestanden' as ergebnis;
