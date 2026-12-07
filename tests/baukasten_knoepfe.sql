-- Abschnitt „Knöpfe“ (Migration 20270104120000_baukasten_knoepfe.sql). Aufbau wie tests/baukasten_gemeinsam.sql.
-- Nur in einer separaten leeren lokalen Datenbank ausführen: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/baukasten_knoepfe.sql
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/baukasten_widgets_gutscheine.sql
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

set role authenticated;
-- Konto 2 (ohne Plus): Knöpfe sind für alle
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.save_my_page($j${"v":2,"theme":{"preset":"crypto"},"sections":[
  {"id":"knop0001","type":"buttons","variant":"row","align":"center","props":{"title":"Los geht's","text":"","size":"l","shape":"pill","items":[
    {"label":"App laden","url":"https://xyntal.com/download","icon":"⬇","look":"glow","fx":"pulse","c":"accent"},
    {"label":"GitHub","url":"https://github.com/x","icon":"★","look":"glass","fx":"lift","c":"text"},
    {"label":"Blog","url":"https://xyntal.com/blog","icon":"","look":"gradient","fx":"shine","c":"accent2"}]}},
  {"id":"knop0002","type":"buttons","variant":"grid","props":{"items":[{"label":"Nur Text"}]}},
  {"id":"timer001","type":"timer","props":{"until":"2027-01-31T19:00:00.000Z"}},
  {"id":"repo0001","type":"repos","props":{"items":[{"title":"x/y","url":"https://github.com/x/y"}]}}]}$j$);
select public.save_my_page_draft('{"v":2,"sections":[{"id":"knop0001","type":"buttons","variant":"stack","props":{"items":[]}}]}');

-- Ungültig: Link ohne http(s), unbekanntes Aussehen/Effekt/Feld, zu viele Knöpfe, zu langer Text, falsche Variante
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","url":"javascript:alert(1)"}]}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","url":"data:text/html,x"}]}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","look":"red;}"}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","fx":"spin"}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","c":"#ff0000"}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"x","html":"<b>"}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{},{},{},{},{},{},{}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"12345678901234567890123456789012345678901"}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","variant":"wall","props":{}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"size":"xl"}}]}')$$, '22023', 'invalid section');
-- Alles andere wie vorher: Code nur mit Plus, Premium-Theme nur mit Paket
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"code0001","type":"code","props":{"html":"<b>x</b>"}}]}')$$, '42501', 'custom code needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"preset":"aurora"},"sections":[]}')$$, '42501', 'design pack needed');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"revi0001","type":"reviews","props":{}}]}')$$, '22023', 'invalid section');
-- Konto 1 (Plus): Knöpfe neben eigenem Code
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.save_my_page('{"v":2,"sections":[{"id":"knop0001","type":"buttons","props":{"items":[{"label":"a","url":"https://a.example.com"}]}},{"id":"code0001","type":"code","props":{"html":"<a href=\"https://x.example.com\">x</a>"}}]}');

reset role;
select 'baukasten_knoepfe: alle Tests bestanden' as ergebnis;
