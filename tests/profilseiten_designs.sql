-- Profilseiten-Designs (Migration 20270111120000_profilseiten_designs.sql): Einzelkauf Aurum/Atelier/Horizon.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/profilseiten_designs.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs wie in tests/design_pakete_entwurf.sql
create schema auth;
create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
grant usage on schema auth, storage to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id bigint generated always as identity, bucket_id text, name text, metadata jsonb);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated;
grant usage on sequence storage.objects_id_seq to anon, authenticated;
create table public.profiles(id uuid primary key, plan text default 'Free', is_premium boolean default false, is_admin boolean default false,
  banned boolean default false, banned_until timestamptz, status text default 'approved', is_verified boolean default false,
  is_beta_tester boolean default false, is_creator boolean default false, banner_path text, avatar_path text);
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid, handle text, name text, is_public boolean default true,
  role text, level text, skills text[], hours int, mode text, city text, looking text, pitch text, link text, design jsonb,
  created_at timestamptz not null default now());
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.card_contact_hidden(u uuid) returns boolean language sql stable as $$ select false $$;
create function public.age_ok(u uuid) returns boolean language sql stable as $$ select true $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
create table public.design_unlocks (user_id uuid not null, design text not null, granted_by uuid, reason text,
  created_at timestamptz not null default now(), revoked_at timestamptz, revoked_by uuid, revoke_seen boolean not null default false,
  primary key (user_id, design));
create table public.design_unlock_log (id bigint generated always as identity primary key, admin_id uuid, user_id uuid not null,
  design text not null, action text not null, reason text, created_at timestamptz not null default now());

\i supabase/migrations/20261228120000_seite_aussehen_gestaltungspaket.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270102120000_cosmetics_aussehen.sql
\i supabase/migrations/20270105120000_aussehen_aufbau_ebenen.sql
\i supabase/migrations/20270106120000_karten_motive_sakura.sql

-- Voraussetzung fehlt (Design-Pakete): bricht ab, ohne etwas anzulegen
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (Voraussetzung fehlt):'
\i supabase/migrations/20270111120000_profilseiten_designs.sql
\set ON_ERROR_STOP on
do $$ begin
  if to_regclass('public.design_items') is not null then raise exception 'ohne Voraussetzung darf nichts angelegt werden'; end if;
end $$;

\i supabase/migrations/20270108120000_design_pakete_entwurf.sql
\i supabase/migrations/20270111120000_profilseiten_designs.sql
-- darf mehrfach laufen
\i supabase/migrations/20270111120000_profilseiten_designs.sql

-- 1 = ohne alles, 2 = kauft Aurum, 3 = Gestaltungspaket (ohne Einzelkauf), 4 = Admin, 5 = gesperrt mit Kauf
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004'),('00000000-0000-0000-0000-000000000005');
insert into public.profiles(id, is_admin, banned) values ('00000000-0000-0000-0000-000000000001', false, false),
  ('00000000-0000-0000-0000-000000000002', false, false), ('00000000-0000-0000-0000-000000000003', false, false),
  ('00000000-0000-0000-0000-000000000004', true, false), ('00000000-0000-0000-0000-000000000005', false, true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001','ohne','Ohne'),
  ('00000000-0000-0000-0000-000000000002','kauf','Kauf'), ('00000000-0000-0000-0000-000000000003','pack','Pack'),
  ('00000000-0000-0000-0000-000000000004','admin','Admin'), ('00000000-0000-0000-0000-000000000005','gesperrt','Gesperrt');
insert into public.design_unlocks(user_id, design, reason) values ('00000000-0000-0000-0000-000000000003', 'gestaltung', 'Test');

-- ---------- 0) Rechte: Tabelle dicht, RPCs nur für die richtige Rolle ----------
do $$ begin
  if (select options->'layout'->>'aurum' from (select public.card_look_options() as options) o) <> 'item' then raise exception 'aurum muss Stufe item haben'; end if;
  if public.card_look_options()->'layout'->>'karte' <> 'pack' then raise exception 'bestehende Stufen müssen bleiben'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.design_items'::regclass) then raise exception 'RLS fehlt'; end if;
  if has_table_privilege('authenticated', 'public.design_items', 'select') or has_table_privilege('anon', 'public.design_items', 'select')
     or has_table_privilege('authenticated', 'public.design_items', 'insert') or has_table_privilege('authenticated', 'public.design_item_log', 'select') then
    raise exception 'Tabelle muss für Clients dicht sein'; end if;
  if has_function_privilege('authenticated', 'public.service_grant_design_item(uuid, text, text)', 'execute')
     or has_function_privilege('anon', 'public.service_grant_design_item(uuid, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.service_revoke_design_item(uuid, text, text)', 'execute')
     or not has_function_privilege('service_role', 'public.service_grant_design_item(uuid, text, text)', 'execute')
     or not has_function_privilege('service_role', 'public.service_revoke_design_item(uuid, text, text)', 'execute') then
    raise exception 'service_*_design_item nur für service_role'; end if;
  if has_function_privilege('anon', 'public.get_my_design_items()', 'execute')
     or not has_function_privilege('authenticated', 'public.get_my_design_items()', 'execute') then
    raise exception 'get_my_design_items nur für angemeldete'; end if;
  if has_function_privilege('authenticated', 'public.design_item_ok(uuid, text)', 'execute') then raise exception 'design_item_ok ist intern'; end if;
  -- Gleiche Identität wie beim Gestaltungspaket: erster Parameter p_uid uuid
  if (select pg_get_function_identity_arguments('public.service_grant_design_item(uuid, text, text)'::regprocedure)) <> 'p_uid uuid, p_item text, p_reason text'
     or (select pg_get_function_identity_arguments('public.service_revoke_design_item(uuid, text, text)'::regprocedure)) <> 'p_uid uuid, p_item text, p_reason text'
     or (select pg_get_function_identity_arguments('public.service_grant_design_pack(uuid, text)'::regprocedure)) <> 'p_uid uuid, p_reason text' then
    raise exception 'Parameter wie beim Gestaltungspaket erwartet'; end if;
end $$;

-- Kein service_role: verweigert (auch für Angemeldete per direktem Aufruf ohne execute-Recht)
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (kein Recht):'
select public.service_grant_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'selbst');
\echo 'Erwarteter Fehler (Tabelle dicht):'
insert into public.design_items(user_id, item) values ('00000000-0000-0000-0000-000000000002', 'aurum');
\echo 'Erwarteter Fehler (Tabelle dicht, lesen):'
select * from public.design_items;
\set ON_ERROR_STOP on
reset role;

-- ---------- 1) Ohne Kauf: nichts nutzbar, auch nicht per manipuliertem look ----------
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  if public.get_my_design_items() <> array[]::text[] then raise exception 'ohne Kauf: keine Designs'; end if;
  v := public.save_my_card_look('{"layout":"aurum","font":"serif"}');
  if v->'look' <> '{"font":"serif"}'::jsonb then raise exception 'ohne Kauf muss aurum wegfallen: %', v->'look'; end if;
  v := public.save_my_card_look('{"layout":["aurum"]}');
  if v->'look' ? 'layout' then raise exception 'Nicht-Text darf nicht durch: %', v->'look'; end if;
end $$;
-- Gestaltungspaket schaltet Einzelartikel NICHT frei
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  if public.get_my_design_items() <> array[]::text[] then raise exception 'Paket: keine Einzel-Designs'; end if;
  v := public.save_my_card_look('{"layout":"horizon"}');
  if v->'look' ? 'layout' then raise exception 'Paket darf horizon nicht freischalten: %', v->'look'; end if;
  v := public.save_my_card_look('{"layout":"magazin"}');
  if v->'look'->>'layout' <> 'magazin' then raise exception 'Paket: magazin bleibt: %', v->'look'; end if;
end $$;
-- Von Hand gesetzt (an der Funktion vorbei): die Anzeige filtert
reset role;
update public.waitlist_cards set look = '{"layout":"atelier","font":"serif"}' where handle in ('ohne', 'pack');
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  if public.get_card_look('ohne') <> '{"font":"serif"}'::jsonb then raise exception 'Anzeige ohne Kauf: %', public.get_card_look('ohne'); end if;
  if public.get_card_look('pack') <> '{"font":"serif"}'::jsonb then raise exception 'Anzeige mit Paket: %', public.get_card_look('pack'); end if;
end $$;
reset role;

-- ---------- 2) Kauf über den App-Server ----------
select set_config('request.jwt.claim.role','service_role',false);
do $$ begin
  if not public.service_grant_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'Aurum gekauft') then raise exception 'grant muss true liefern'; end if;
  if not public.service_grant_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'Aurum gekauft') then raise exception 'zweites grant: true (erledigt)'; end if;
  if public.service_grant_design_item('00000000-0000-0000-0000-0000000000ff', 'aurum', 'x') then raise exception 'ohne Konto: false'; end if;
  if (select count(*) from public.design_item_log where action = 'grant') <> 1 then raise exception 'Protokoll: genau ein grant'; end if;
  perform public.service_grant_design_item('00000000-0000-0000-0000-000000000005', 'horizon', 'gekauft');
end $$;
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (unbekannter Artikel):'
select public.service_grant_design_item('00000000-0000-0000-0000-000000000002', 'gold', 'x');
\set ON_ERROR_STOP on
select set_config('request.jwt.claim.role','',false);
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (Aufruf ohne service_role):'
select public.service_grant_design_item('00000000-0000-0000-0000-000000000002', 'atelier', 'x');
\set ON_ERROR_STOP on

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  if public.get_my_design_items() <> array['aurum']::text[] then raise exception 'Kauf: aurum erwartet: %', public.get_my_design_items(); end if;
  v := public.save_my_card_look('{"layout":"aurum","overlay":"snow"}');
  if v->'look' <> '{"layout":"aurum"}'::jsonb then raise exception 'aurum ja, Paket-Ebene ohne Paket nein: %', v->'look'; end if;
  -- nur der gekaufte Artikel
  v := public.save_my_card_look('{"layout":"atelier"}');
  if v->'look' ? 'layout' then raise exception 'atelier nicht gekauft: %', v->'look'; end if;
  v := public.save_my_card_look('{"layout":"aurum"}');
end $$;
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  if public.get_card_look('kauf') <> '{"layout":"aurum"}'::jsonb then raise exception 'öffentlich: aurum erwartet: %', public.get_card_look('kauf'); end if;
end $$;
-- Gesperrtes Konto: trotz Kauf nichts
reset role;
do $$ begin
  if public.design_item_ok('00000000-0000-0000-0000-000000000005', 'horizon') then raise exception 'gesperrt: nicht nutzbar'; end if;
  if public.card_look_clean('{"layout":"horizon"}', '00000000-0000-0000-0000-000000000005', false) ? 'layout' then raise exception 'gesperrt: Anzeige ohne horizon'; end if;
end $$;

-- ---------- 3) Admin: alle drei, ohne Kauf ----------
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$ declare v jsonb; begin
  if public.get_my_design_items() <> array['atelier', 'aurum', 'horizon']::text[] then raise exception 'Admin: alle drei: %', public.get_my_design_items(); end if;
  v := public.save_my_card_look('{"layout":"horizon"}');
  if v->'look'->>'layout' <> 'horizon' then raise exception 'Admin: horizon erwartet: %', v->'look'; end if;
end $$;
reset role;

-- ---------- 4) Widerruf: Anzeige fällt auf Standard, gespeicherter Wert bleibt ----------
select set_config('request.jwt.claim.role','service_role',false);
do $$ begin
  if not public.service_revoke_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'Kauf erstattet') then raise exception 'revoke: true'; end if;
  if public.service_revoke_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'Kauf erstattet') then raise exception 'zweites revoke: false'; end if;
  if public.service_revoke_design_item('00000000-0000-0000-0000-000000000002', 'atelier', 'x') then raise exception 'nie gekauft: false'; end if;
end $$;
select set_config('request.jwt.claim.role','',false);
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  if public.get_card_look('kauf') <> '{}'::jsonb then raise exception 'nach Widerruf: Standard erwartet: %', public.get_card_look('kauf'); end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  if public.get_my_design_items() <> array[]::text[] then raise exception 'nach Widerruf: keine Designs'; end if;
  -- andere Ebene ändern (Aufbau fehlt oder gleich): gespeichertes aurum bleibt
  perform public.save_my_card_look('{"font":"serif"}');
  perform public.save_my_card_look('{"font":"mincho","layout":"aurum"}');
end $$;
reset role;
do $$ declare raw jsonb; begin
  select look into raw from public.waitlist_cards where handle = 'kauf';
  if raw <> '{"font":"mincho","layout":"aurum"}'::jsonb then raise exception 'gespeicherter Wert muss bleiben: %', raw; end if;
end $$;
-- Erneuter Kauf: ohne Zutun wieder da
select set_config('request.jwt.claim.role','service_role',false);
select public.service_grant_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'erneut gekauft');
select set_config('request.jwt.claim.role','',false);
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  if public.get_card_look('kauf') <> '{"font":"mincho","layout":"aurum"}'::jsonb then raise exception 'nach erneutem Kauf: %', public.get_card_look('kauf'); end if;
end $$;
reset role;
-- Widerrufen und Aufbau selbst ändern: neuer Wert ersetzt
select set_config('request.jwt.claim.role','service_role',false);
select public.service_revoke_design_item('00000000-0000-0000-0000-000000000002', 'aurum', 'Kauf erstattet');
select set_config('request.jwt.claim.role','',false);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.save_my_card_look('{"layout":"standard"}') is not null as ok;
reset role;
do $$ declare raw jsonb; begin
  select look into raw from public.waitlist_cards where handle = 'kauf';
  if raw <> '{"layout":"standard"}'::jsonb then raise exception 'eigene Änderung muss ersetzen: %', raw; end if;
  if (select count(*) from public.design_item_log where user_id = '00000000-0000-0000-0000-000000000002') <> 4 then
    raise exception 'Protokoll: 2 grant, 2 revoke erwartet'; end if;
end $$;
\echo 'profilseiten_designs: alles grün'
