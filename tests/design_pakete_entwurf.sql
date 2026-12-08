-- Design-Teile mit Freigabe (Migration 20270108120000_design_pakete_entwurf.sql): gesperrte Teile nur für Admins.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/design_pakete_entwurf.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs wie in tests/cosmetics_aussehen.sql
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
\i supabase/migrations/20261228120000_seite_aussehen_gestaltungspaket.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270102120000_cosmetics_aussehen.sql

-- Voraussetzung fehlt (Aufbau/Overlay): bricht ab, ohne etwas zu ändern
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (Voraussetzung fehlt):'
\i supabase/migrations/20270108120000_design_pakete_entwurf.sql
\set ON_ERROR_STOP on
do $$ begin
  if to_regclass('public.cosmetic_items') is not null then raise exception 'ohne Voraussetzung darf nichts angelegt werden'; end if;
end $$;

\i supabase/migrations/20270105120000_aussehen_aufbau_ebenen.sql
\i supabase/migrations/20270106120000_karten_motive_sakura.sql
\i supabase/migrations/20270108120000_design_pakete_entwurf.sql
-- darf mehrfach laufen und überschreibt keinen geänderten Status
update public.cosmetic_items set status = 'live' where id = 'noir.dornenrose.rahmen';
\i supabase/migrations/20270108120000_design_pakete_entwurf.sql
do $$ begin
  if (select status from public.cosmetic_items where id = 'noir.dornenrose.rahmen') <> 'live' then raise exception 'erneuter Lauf hat Status überschrieben'; end if;
  if (select count(*) from public.cosmetic_items) < 100 then raise exception 'Katalog unvollständig'; end if;
  if exists (select 1 from public.cosmetic_items where id like 'kol.%' and status <> 'live') then raise exception 'kol.* muss live sein'; end if;
  if exists (select 1 from public.cosmetic_items where id not like 'kol.%' and id <> 'noir.dornenrose.rahmen' and status <> 'admin_only') then
    raise exception 'alte Teile müssen admin_only sein'; end if;
end $$;
update public.cosmetic_items set status = 'admin_only' where id = 'noir.dornenrose.rahmen';

-- 1 = Free, 3 = Free mit Gestaltungspaket, 4 = Admin, 5 = Admin ohne bestätigte 2FA (mfa_ok aus)
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id, plan, is_premium, is_admin) values ('00000000-0000-0000-0000-000000000001','Free',false,false),
  ('00000000-0000-0000-0000-000000000003','Free',false,false), ('00000000-0000-0000-0000-000000000004','Free',false,true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001','free','Free'),
  ('00000000-0000-0000-0000-000000000003','pack','Pack'), ('00000000-0000-0000-0000-000000000004','admin','Admin');
insert into public.design_unlocks(user_id, design, reason) values ('00000000-0000-0000-0000-000000000003', 'gestaltung', 'Test');

-- ---------- 1) Nicht-Admin mit Paket: live bleibt, gesperrt und unbekannt fallen weg ----------
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"frame":"kol.jade.rahmen","deco":"kol.frost.deko","effect":"kol.jade.effekt","frames":{"card":"kol.jade.rahmen","page":"none"}}');
  if v->'look' <> '{"frame":"kol.jade.rahmen","deco":"kol.frost.deko","effect":"kol.jade.effekt","frames":{"card":"kol.jade.rahmen","page":"none"}}'::jsonb then
    raise exception 'live muss bleiben: %', v->'look'; end if;
  v := public.save_my_card_look('{"frame":"noir.dornenrose.rahmen","deco":"gibt.es.nicht","theme":"theme.tiefsee","frames":{"card":"noir.dornenrose.rahmen"}}');
  if v->'look' <> '{}'::jsonb then raise exception 'gesperrt/unbekannt muss weg: %', v->'look'; end if;
  -- Katalog: nur live sichtbar
  if exists (select 1 from public.cosmetic_items where status <> 'live') then raise exception 'RLS: gesperrte Teile sichtbar'; end if;
  v := public.get_cosmetics_access();
  if (v->>'admin')::boolean or jsonb_array_length(v->'draft') <> 0 or not (v->'live' ? 'kol.jade.rahmen') or v->'live' ? 'noir.dornenrose.rahmen' then
    raise exception 'access Nicht-Admin falsch: %', v; end if;
end $$;
-- Status ändern: nur Admin
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (kein Admin):'
select public.admin_set_cosmetic_status(array['noir.dornenrose.rahmen'], 'live');
\set ON_ERROR_STOP on

-- ---------- 2) Admin: alles sichtbar, Status ändern mit Protokoll ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$ declare v jsonb; n int; begin
  v := public.save_my_card_look('{"frame":"noir.dornenrose.rahmen","theme":"theme.tiefsee","frames":{"card":"noir.dornenrose.rahmen"}}');
  if v->'look' <> '{"frame":"noir.dornenrose.rahmen","theme":"theme.tiefsee","frames":{"card":"noir.dornenrose.rahmen"}}'::jsonb then raise exception 'Admin muss alles behalten: %', v->'look'; end if;
  if (select count(*) from public.cosmetic_items) < 100 then raise exception 'RLS: Admin sieht nicht alles'; end if;
  v := public.get_cosmetics_access();
  if not (v->>'admin')::boolean or jsonb_array_length(v->'draft') < 80 then raise exception 'access Admin falsch'; end if;
  n := public.admin_set_cosmetic_status(array['theme.tiefsee', 'theme.papier'], 'live');
  if n <> 2 then raise exception 'zwei Teile freigeschaltet erwartet: %', n; end if;
  n := public.admin_set_cosmetic_status(array['theme.tiefsee'], 'live');
  if n <> 0 then raise exception 'zweites Freischalten darf nichts ändern: %', n; end if;
  if (select count(*) from public.cosmetic_status_log) <> 2 then raise exception 'Protokoll falsch'; end if;
end $$;
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (falscher Status):'
select public.admin_set_cosmetic_status(array['theme.tiefsee'], 'weg');
\set ON_ERROR_STOP on

-- ---------- 3) Fremde Profile: Nicht-Admin sieht beim Admin nur Freigegebenes ----------
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare v jsonb; begin
  v := public.get_card_look('admin');
  if v <> '{"theme":"theme.tiefsee"}'::jsonb then raise exception 'Gast sieht beim Admin Gesperrtes: %', v; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$ declare v jsonb; begin
  v := public.get_card_look('admin');
  if v <> '{"frame":"noir.dornenrose.rahmen","theme":"theme.tiefsee","frames":{"card":"noir.dornenrose.rahmen"}}'::jsonb then raise exception 'Admin sieht sein Profil nicht ganz: %', v; end if;
end $$;

-- ---------- 4) Schon angewendete, jetzt gesperrte Teile: Anzeige leer, gespeicherter Wert bleibt ----------
reset role;
update public.waitlist_cards set look = '{"frame":"noir.dornenrose.rahmen","deco":"noir.dornenrose.deko","font":"serif","frames":{"card":"noir.dornenrose.rahmen","profile":"kol.jade.rahmen"}}' where handle = 'pack';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.get_card_look('pack');
  if v <> '{"font":"serif","frames":{"profile":"kol.jade.rahmen"}}'::jsonb then raise exception 'Anzeige muss auf Standard fallen: %', v; end if;
  -- andere Ebene ändern: gesperrte Werte bleiben gespeichert (Oberfläche schickt sie mit oder lässt sie weg)
  perform public.save_my_card_look('{"font":"mono","frame":"noir.dornenrose.rahmen","frames":{"profile":"kol.jade.rahmen"}}');
end $$;
reset role;
do $$ declare raw jsonb; begin
  select look into raw from public.waitlist_cards where handle = 'pack';
  if raw <> '{"font":"mono","frame":"noir.dornenrose.rahmen","deco":"noir.dornenrose.deko","frames":{"card":"noir.dornenrose.rahmen","profile":"kol.jade.rahmen"}}'::jsonb then
    raise exception 'gesperrte Werte müssen gespeichert bleiben: %', raw; end if;
end $$;
set role authenticated;
-- Ebene selbst ändern: neuer Wert ersetzt; „Keins“ ersetzt auch
select public.save_my_card_look('{"font":"mono","frame":"kol.frost.rahmen","deco":"none","frames":{"card":"none","profile":"kol.jade.rahmen"}}') is not null as ok;
reset role;
do $$ declare raw jsonb; begin
  select look into raw from public.waitlist_cards where handle = 'pack';
  if raw <> '{"font":"mono","frame":"kol.frost.rahmen","frames":{"card":"none","profile":"kol.jade.rahmen"}}'::jsonb then
    raise exception 'eigene Änderung muss ersetzen: %', raw; end if;
end $$;
-- Admin schaltet frei: früher angewendetes Teil ist ohne Zutun wieder da
reset role;
update public.waitlist_cards set look = '{"deco":"noir.dornenrose.deko"}' where handle = 'pack';
update public.cosmetic_items set status = 'live' where id = 'noir.dornenrose.deko';
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  if public.get_card_look('pack') <> '{"deco":"noir.dornenrose.deko"}'::jsonb then raise exception 'nach Freigabe muss es wieder da sein'; end if;
end $$;

-- ---------- 5) Ohne Paket: auch live-Teile nicht (wie bisher) ----------
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"frame":"kol.jade.rahmen"}');
  if v->'look' <> '{}'::jsonb then raise exception 'ohne Paket muss weg: %', v->'look'; end if;
end $$;
reset role;

-- ---------- 6) Wunsch-Link „store“/„shop“ gesperrt ----------
create function public.handle_lookalike(a text, b text) returns boolean language sql immutable as $$ select false $$;
create trigger t_reject_page_handles before insert or update of handle on public.waitlist_cards for each row execute function public.reject_page_handles();
do $$ declare h text; begin
  foreach h in array array['store', 'shop'] loop
    begin
      insert into public.waitlist_cards(user_id, handle, name) values (null, h, 'X');
      raise exception 'Wunsch-Link % muss gesperrt sein', h;
    exception when check_violation then null;
    end;
  end loop;
  insert into public.waitlist_cards(user_id, handle, name) values (null, 'storeliebe', 'X');
end $$;
\echo 'design_pakete_entwurf: alles grün'
