-- Dauerhaft ausgeblendete Karten (Migration 20270113120000_admin_hidden.sql). Aufbau wie tests/baukasten_karte.sql.
-- Nur in einer separaten leeren lokalen Datenbank ausführen: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/admin_hidden.sql
-- Start aus dem Projektordner (psql liest die Migrationen relativ dazu).
\set ON_ERROR_STOP on

-- Rollen wie in Supabase
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs (wie tests/baukasten_karte.sql); waitlist_cards mit bigint-Id und den Spaltenrechten wie auf Produktion
create schema auth;
create schema storage;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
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
create table public.waitlist_cards(id bigint generated always as identity primary key, user_id uuid unique, handle text, name text, role text, level text,
  skills text[] default '{}', hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, note text not null default '',
  is_public boolean not null default false, updated_at timestamptz not null default now());
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text, position int, active boolean default true,
  created_at timestamptz default now(), visible_from timestamptz, visible_until timestamptz);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
create function public.content_problem(p text) returns text language sql stable as $$ select case when lower(coalesce(p,'')) ~ 'arschloch' then 'beleidigung' end $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;
create function public.link_window_open(p_from timestamptz, p_until timestamptz) returns boolean language sql stable as $$ select true $$;
-- Altersgrenze wie auf Produktion (20261113140000_age_gate_publishing.sql und Nachfolger)
create table public.member_birthdates(id uuid primary key, birthdate date not null, set_at timestamptz not null default now());
create function public.age_check_start() returns timestamptz language sql immutable as $$ select '2026-11-17 11:00:00+00'::timestamptz $$;
create function public.age_ok(p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select p_id is not null and case
    when exists (select 1 from public.member_birthdates b where b.id = p_id)
      then exists (select 1 from public.member_birthdates b where b.id = p_id and b.birthdate <= (current_date - interval '16 years')::date)
    else exists (select 1 from public.profiles p where p.id = p_id and p.created_at < public.age_check_start())
  end $$;
grant select on public.waitlist_cards to authenticated;
grant update (handle, is_public, note) on public.waitlist_cards to authenticated;
grant select, insert, update, delete on public.waitlist_cards to service_role;

-- Seiten-Funktionen wie in tests/baukasten_karte.sql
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
\i supabase/migrations/20261226120000_profil_baukasten.sql
\i supabase/migrations/20261231140000_versteckte_abschnitte.sql
\i supabase/migrations/20261231150000_baukasten_ausbau.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270103120000_baukasten_gemeinsam.sql
\i supabase/migrations/20270104120000_baukasten_knoepfe.sql
\i supabase/migrations/20261230120000_mcp_karte_links.sql
\i supabase/migrations/20261231130000_app_seite_baukasten.sql
\i supabase/migrations/20270110120000_baukasten_karte.sql

-- Konten: 1 Mitglied (wird ausgeblendet), 2 Mitglied (normal), 3 Admin, 4 Bestand (Admin hatte ausgeblendet),
-- 5 wartet auf Altersgrenze (Geburtsdatum NACH dem letzten Speichern eingetragen), 6 ohne Wunsch-Link
insert into auth.users values ('00000000-0000-0000-0000-000000000001','a@x.de'), ('00000000-0000-0000-0000-000000000002','b@x.de'),
  ('00000000-0000-0000-0000-000000000003','admin@x.de'), ('00000000-0000-0000-0000-000000000004','alt@x.de'),
  ('00000000-0000-0000-0000-000000000005','neu@x.de'), ('00000000-0000-0000-0000-000000000006','ohne@x.de');
insert into public.profiles(id, is_admin, created_at) values
  ('00000000-0000-0000-0000-000000000001', false, '2026-10-01'), ('00000000-0000-0000-0000-000000000002', false, '2026-10-01'),
  ('00000000-0000-0000-0000-000000000003', true, '2026-10-01'), ('00000000-0000-0000-0000-000000000004', false, '2026-10-01'),
  ('00000000-0000-0000-0000-000000000005', false, '2026-11-25'), ('00000000-0000-0000-0000-000000000006', false, '2026-10-01');
insert into public.waitlist_cards(user_id, handle, name, is_public, updated_at) values
  ('00000000-0000-0000-0000-000000000001', 'anna', 'Anna', true, '2026-11-20'),
  ('00000000-0000-0000-0000-000000000002', 'bert', 'Bert', true, '2026-11-20'),
  ('00000000-0000-0000-0000-000000000003', 'admin', 'Admin', true, '2026-11-20'),
  ('00000000-0000-0000-0000-000000000004', 'alt', 'Alt', false, '2026-11-20'),
  ('00000000-0000-0000-0000-000000000005', 'neu', 'Neu', false, '2026-11-26'),
  ('00000000-0000-0000-0000-000000000006', null, 'Ohne', false, '2026-11-20');
-- Konto 5: beim Speichern am 26.11. ohne Geburtsdatum (age_ok false), Datum erst am 03.12. eingetragen
insert into public.member_birthdates values ('00000000-0000-0000-0000-000000000005', '2000-01-01', '2026-12-03');

-- Migration zweimal (darf mehrfach laufen)
\i supabase/migrations/20270113120000_admin_hidden.sql
\i supabase/migrations/20270113120000_admin_hidden.sql

create schema xtest;
grant usage on schema xtest to anon, authenticated, service_role;
create function xtest.expect_fail(p_sql text, p_state text, p_msg text) returns void language plpgsql as $$
declare v_state text := null; v_err text := null;
begin
  begin execute p_sql; exception when others then v_state := sqlstate; v_err := sqlerrm; end;
  if v_err is null or v_state <> p_state or v_err not like (p_msg || '%') then
    raise exception 'erwarteter Fehler % (%) fehlt, erhalten: % (%) bei: %', p_msg, p_state, coalesce(v_err, 'kein Fehler'), v_state, p_sql;
  end if;
end $$;
grant execute on function xtest.expect_fail(text, text, text) to anon, authenticated;
-- Zustand einer Karte prüfen
create function xtest.expect(p_handle text, p_public boolean, p_hidden boolean, p_step text) returns void language plpgsql as $$
declare r record;
begin
  select is_public, admin_hidden into r from public.waitlist_cards where coalesce(handle, name) = p_handle;
  if r.is_public is distinct from p_public or r.admin_hidden is distinct from p_hidden then
    raise exception '%: % erwartet is_public=% admin_hidden=%, ist % %', p_step, p_handle, p_public, p_hidden, r.is_public, r.admin_hidden;
  end if;
end $$;
grant execute on function xtest.expect(text, boolean, boolean, text) to anon, authenticated, service_role;
-- Eine SECURITY-DEFINER-Funktion, die (fälschlich) admin_hidden mitschreibt: der Trigger muss das abfangen
create function xtest.member_writes_hidden(p_value boolean) returns void language sql security definer set search_path = '' as $$
  update public.waitlist_cards set admin_hidden = p_value, is_public = true where user_id = auth.uid() $$;
grant execute on function xtest.member_writes_hidden(boolean) to authenticated;

-- Übernahme: Konto 4 (age_ok beim Speichern) wird admin_hidden, Konto 5 (wartet auf Altersgrenze) nicht, Konto 6 ohne Link nicht
select xtest.expect('alt', false, true, 'Übernahme');
select xtest.expect('neu', false, false, 'Übernahme Altersgrenze');
select xtest.expect('Ohne', false, false, 'Übernahme ohne Link');
select xtest.expect('anna', true, false, 'Start');
select xtest.expect('bert', true, false, 'Start');

-- Mitglied kann admin_hidden nicht direkt setzen und die RPC nicht aufrufen
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select xtest.expect_fail($$update public.waitlist_cards set admin_hidden = true where handle = 'anna'$$, '42501', 'permission denied');
select xtest.expect_fail($$select public.admin_set_card_hidden((select id from public.waitlist_cards where handle = 'anna'), true)$$, '42501', 'not allowed');
reset role;
set role anon;
select set_config('request.jwt.claim.role', 'anon', false);
select set_config('request.jwt.claim.sub', '', false);
select xtest.expect_fail($$select public.admin_set_card_hidden(1, true)$$, '42501', 'permission denied');
reset role;

-- Admin blendet Anna aus (und eine unbekannte Karte gibt einen Fehler)
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
do $$ declare v jsonb; begin
  v := public.admin_set_card_hidden((select id from public.waitlist_cards where handle = 'anna'), true);
  if v->>'is_public' <> 'false' or v->>'admin_hidden' <> 'true' then raise exception 'Antwort beim Ausblenden: %', v; end if;
end $$;
select xtest.expect_fail($$select public.admin_set_card_hidden(999999, true)$$, 'P0002', 'card not found');
select xtest.expect_fail($$select public.admin_set_card_hidden(1, null)$$, '22023', 'hidden missing');
reset role;
select xtest.expect('anna', false, true, 'Admin blendet aus');

-- Mitglied speichert: save_my_page, save_my_page_draft, direktes is_public = true, Funktion mit admin_hidden = false
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.save_my_page('{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"Seite"}}]}');
select xtest.expect('anna', false, true, 'save_my_page');
select public.save_my_page_draft('{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"Entwurf"}}]}');
select xtest.expect('anna', false, true, 'save_my_page_draft');
update public.waitlist_cards set is_public = true where handle = 'anna';
select xtest.expect('anna', false, true, 'Mitglied setzt is_public');
select xtest.member_writes_hidden(false);
select xtest.expect('anna', false, true, 'Mitglied setzt admin_hidden über Funktion');
reset role;

-- App-Server: service_member_save_page(_draft) und direktes Service-UPDATE von page (wie minorReset.ts)
set role service_role;
select set_config('request.jwt.claim.role', 'service_role', false);
select set_config('request.jwt.claim.sub', '', false);
select public.service_member_save_page('00000000-0000-0000-0000-000000000001', '{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"App"}}]}');
select xtest.expect('anna', false, true, 'service_member_save_page');
select public.service_member_save_page_draft('00000000-0000-0000-0000-000000000001', '{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"App-Entwurf"}}]}');
select xtest.expect('anna', false, true, 'service_member_save_page_draft');
update public.waitlist_cards set page = null, page_draft = null where handle = 'anna';
select xtest.expect('anna', false, true, 'Service-UPDATE page');
update public.waitlist_cards set is_public = true where handle = 'anna';
select xtest.expect('anna', false, true, 'Service-UPDATE is_public');
reset role;

-- Ein direktes is_public = false eines Admins blendet NICHT dauerhaft aus (z. B. admin_design_unlock, save_my_card)
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
update public.waitlist_cards set is_public = false where handle = 'bert';
select xtest.expect('bert', true, false, 'Admin schreibt is_public direkt');
update public.waitlist_cards set is_public = false where handle = 'admin';
select xtest.expect('admin', true, false, 'Admin speichert eigene Karte');
-- Admin blendet Anna wieder ein, die Bestandskarte ebenfalls
do $$ declare v jsonb; begin
  v := public.admin_set_card_hidden((select id from public.waitlist_cards where handle = 'anna'), false);
  if v->>'is_public' <> 'true' or v->>'admin_hidden' <> 'false' then raise exception 'Antwort beim Einblenden: %', v; end if;
end $$;
select public.admin_set_card_hidden((select id from public.waitlist_cards where handle = 'alt'), false);
-- Ausblenden einer Karte, die wegen der Altersgrenze noch unsichtbar ist, gilt auch danach
select public.admin_set_card_hidden((select id from public.waitlist_cards where handle = 'neu'), true);
reset role;
select xtest.expect('anna', true, false, 'Admin blendet ein');
select xtest.expect('alt', true, false, 'Admin blendet Bestand ein');
select xtest.expect('neu', false, true, 'Admin blendet wartende Karte aus');

-- Normale Karten bleiben öffentlich: Mitglied speichert, App-Server speichert
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.save_my_page('{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"Bert"}}]}');
reset role;
set role service_role;
select set_config('request.jwt.claim.role', 'service_role', false);
select set_config('request.jwt.claim.sub', '', false);
select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"text0001","type":"text","props":{"text":"Bert App"}}]}');
update public.waitlist_cards set page = null where handle = 'bert';
-- Wartende Karte (Konto 5) wird beim nächsten Speichern NICHT öffentlich, weil der Admin sie ausgeblendet hat
update public.waitlist_cards set page = null where handle = 'neu';
reset role;
select xtest.expect('bert', true, false, 'Normale Karte');
select xtest.expect('anna', true, false, 'Wieder eingeblendet');
select xtest.expect('neu', false, true, 'Ausgeblendet trotz Altersnachweis');
-- Ohne Geburtsdatum ab 16 bleibt eine Karte unsichtbar, auch wenn nicht ausgeblendet
update public.member_birthdates set birthdate = current_date - interval '10 years' where id = '00000000-0000-0000-0000-000000000005';
select set_config('request.jwt.claim.role', '', false);
update public.waitlist_cards set admin_hidden = false where handle = 'neu';
select xtest.expect('neu', false, false, 'Altersgrenze');

-- Mitglied legt über eine Funktion eine neue Karte mit admin_hidden = true an: wird false
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000006', false);
reset role;
create function xtest.member_inserts_hidden() returns void language sql security definer set search_path = '' as $$
  insert into public.waitlist_cards(user_id, handle, name, admin_hidden) values (null, 'neuekarte', 'Neue', true) $$;
select set_config('request.jwt.claim.role', 'anon', false);
select xtest.member_inserts_hidden();
select set_config('request.jwt.claim.role', '', false);
select xtest.expect('neuekarte', false, false, 'INSERT anon');

select 'admin_hidden: alle Tests bestanden' as ergebnis;
