-- Aufbau ('layout') und Overlay ('overlay') im Aussehen der Seite (Migration 20270105120000_aussehen_aufbau_ebenen.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/aussehen_aufbau_ebenen.sql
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

-- Voraussetzung fehlt: bricht ab, ohne etwas zu ändern
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (Voraussetzung fehlt):'
\i supabase/migrations/20270105120000_aussehen_aufbau_ebenen.sql
\set ON_ERROR_STOP on
do $$ begin
  if public.card_look_options() ? 'layout' then raise exception 'ohne Voraussetzung darf nichts geändert werden'; end if;
end $$;

\i supabase/migrations/20270102120000_cosmetics_aussehen.sql
-- darf mehrfach laufen
\i supabase/migrations/20270105120000_aussehen_aufbau_ebenen.sql
\i supabase/migrations/20270105120000_aussehen_aufbau_ebenen.sql

-- 1 = Free, 2 = Plus (is_premium, kein Paket), 3 = Free mit Gestaltungspaket, 4 = Admin
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id, plan, is_premium, is_admin) values ('00000000-0000-0000-0000-000000000001','Free',false,false),
  ('00000000-0000-0000-0000-000000000002','Pro',true,false), ('00000000-0000-0000-0000-000000000003','Free',false,false),
  ('00000000-0000-0000-0000-000000000004','Free',false,true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001','free','Free'),
  ('00000000-0000-0000-0000-000000000002','plus','Plus'), ('00000000-0000-0000-0000-000000000003','pack','Pack'),
  ('00000000-0000-0000-0000-000000000004','admin','Admin');
insert into public.design_unlocks(user_id, design, reason) values ('00000000-0000-0000-0000-000000000003', 'gestaltung', 'Test');

-- ---------- 0) Werte und Stufen ----------
do $$ declare o jsonb := public.card_look_options(); begin
  if o->'layout' <> '{"standard":"free","karte":"pack","portfolio":"pack","magazin":"pack","buehne":"pack"}'::jsonb then
    raise exception 'layout-Optionen falsch: %', o->'layout';
  end if;
  if o->'overlay' <> '{"none":"free","snow":"pack","stardust":"pack","grain":"pack","rain":"pack","fireflies":"pack","scanlines":"pack"}'::jsonb then
    raise exception 'overlay-Optionen falsch: %', o->'overlay';
  end if;
  -- alte Werte unverändert
  if o->'font' <> '{"sans":"free","serif":"free","display":"pack","mono":"pack","rounded":"pack"}'::jsonb
     or o->'cursor' <> '{"default":"free","dot":"pack","ring":"pack","glow":"pack"}'::jsonb then
    raise exception 'alte Optionen verändert: %', o;
  end if;
end $$;

set role authenticated;

-- ---------- 1) Mit Paket (und Admin) bleiben alle gültigen Werte ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; l text; o text; begin
  foreach l in array array['standard', 'karte', 'portfolio', 'magazin', 'buehne'] loop
    foreach o in array array['none', 'snow', 'stardust', 'grain', 'rain', 'fireflies', 'scanlines'] loop
      v := public.save_my_card_look(jsonb_build_object('layout', l, 'overlay', o, 'font', 'mono'));
      if v->'look' <> jsonb_build_object('layout', l, 'overlay', o, 'font', 'mono') then raise exception 'Paket: % / % muss bleiben: %', l, o, v->'look'; end if;
    end loop;
  end loop;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"layout":"buehne","overlay":"scanlines"}');
  if v->'look' <> '{"layout":"buehne","overlay":"scanlines"}'::jsonb then raise exception 'Admin: muss bleiben: %', v->'look'; end if;
end $$;

-- ---------- 2) Ohne Paket fallen Paket-Werte weg (auch mit Plus); standard/none bleiben ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"layout":"portfolio","overlay":"snow","avatar":"square"}');
  if v->'look' <> '{"avatar":"square"}'::jsonb then raise exception 'Plus: layout/overlay müssen weg: %', v->'look'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"layout":"magazin","overlay":"rain"}');
  if v->'look' <> '{}'::jsonb then raise exception 'Free: layout/overlay müssen weg: %', v->'look'; end if;
  v := public.save_my_card_look('{"layout":"standard","overlay":"none"}');
  if v->'look' <> '{"layout":"standard","overlay":"none"}'::jsonb then raise exception 'Free: standard/none müssen bleiben: %', v->'look'; end if;
end $$;

-- ---------- 3) Ungültige Werte fallen weg (auch mit Paket) ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; x jsonb; begin
  foreach x in array array['{"layout":"Karte"}', '{"layout":"grid"}', '{"layout":5}', '{"layout":["karte"]}',
      '{"layout":{"karte":1}}', '{"layout":null}', '{"layout":true}', '{"layout":"karte "}',
      '{"overlay":"Snow"}', '{"overlay":"confetti"}', '{"overlay":1}', '{"overlay":["snow"]}', '{"overlay":""}',
      '{"overlay":"<script>"}', '{"overlay":false}']::jsonb[] loop
    v := public.save_my_card_look(x);
    if v->'look' <> '{}'::jsonb then raise exception 'ungültig muss weg: % → %', x, v->'look'; end if;
  end loop;
  -- Unbekannte Schlüssel ändern nichts
  v := public.save_my_card_look('{"layout":"karte","layouts":"magazin","overlay2":"snow"}');
  if v->'look' <> '{"layout":"karte"}'::jsonb then raise exception 'unbekannte Schlüssel: %', v->'look'; end if;
end $$;

-- ---------- 4) Öffentliche Anzeige und Rücknahme des Pakets ----------
reset role;
update public.waitlist_cards set look = '{"layout":"portfolio","overlay":"fireflies","font":"serif"}' where handle in ('plus', 'pack');
set role anon;
do $$ declare v jsonb; begin
  v := public.get_card_look('plus');
  if v <> '{"font":"serif"}'::jsonb then raise exception 'anon/Plus: layout/overlay müssen weg: %', v; end if;
  v := public.get_card_look('pack');
  if v <> '{"layout":"portfolio","overlay":"fireflies","font":"serif"}'::jsonb then raise exception 'anon/Paket: müssen bleiben: %', v; end if;
  -- Mitgliederliste zeigt weiterhin nur deco, plate, still
  if exists (select 1 from jsonb_array_elements(public.get_member_cards()) x where x->'look' ?| array['layout', 'overlay']) then
    raise exception 'Mitgliederliste darf layout/overlay nicht zeigen';
  end if;
end $$;
reset role;
update public.design_unlocks set revoked_at = now() where user_id = '00000000-0000-0000-0000-000000000003';
set role anon;
do $$ declare v jsonb; begin
  v := public.get_card_look('pack');
  if v ?| array['layout', 'overlay'] then raise exception 'nach Rücknahme noch sichtbar: %', v; end if;
end $$;
reset role;
update public.design_unlocks set revoked_at = null where user_id = '00000000-0000-0000-0000-000000000003';
set role anon;
do $$ begin
  if public.get_card_look('pack')->>'overlay' <> 'fireflies' then raise exception 'nach erneuter Freischaltung fehlt overlay'; end if;
end $$;
reset role;

-- ---------- 5) Größe: größtmöglicher gesäuberter Look mit layout und overlay passt in 2400 Bytes ----------
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; w text := repeat('w', 48); begin
  v := public.save_my_card_look(jsonb_build_object('font','rounded','fx','shimmer','avatar','hexagon','cursor','ring',
    'layout','portfolio','overlay','scanlines','still',true,
    'music','00000000-0000-0000-0000-000000000003/11111111-1111-1111-1111-111111111111.webm','music_own',true,'music_title',repeat('€', 60),
    'wl',true,'wl_text',repeat('€', 80),
    'deco',w,'frame',w,'plate',w,'effect',w,'bubble',w,'banner',w,'theme',w,
    'frames',jsonb_build_object('card',w,'profile',w,'nameplate',w,'message',w,'banner',w,'page',w)));
  if octet_length((v->'look')::text) > 2400 then raise exception 'gesäuberter Look zu groß: %', octet_length((v->'look')::text); end if;
  if v->'look'->>'overlay' <> 'scanlines' or v->'look'->>'layout' <> 'portfolio' then raise exception 'großer Look nicht gespeichert'; end if;
  raise notice 'größter gesäuberter Look: % Bytes', octet_length((v->'look')::text);
end $$;
reset role;

-- card_look_clean bleibt intern
do $$ begin
  if has_function_privilege('authenticated', 'public.card_look_clean(jsonb, uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public.card_look_clean(jsonb, uuid, boolean)', 'execute') then
    raise exception 'card_look_clean darf nicht aufrufbar sein';
  end if;
end $$;

select 'aussehen_aufbau_ebenen: alle Tests bestanden' as ergebnis;
