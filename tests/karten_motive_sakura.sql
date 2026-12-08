-- Kirschblüten-Set: Motive, Schrift „Mincho“, Look in der Mitgliederliste, eigener Look für die App
-- (Migration 20270106120000_karten_motive_sakura.sql). Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/karten_motive_sakura.sql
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
\i supabase/migrations/20270102120000_cosmetics_aussehen.sql

-- Voraussetzung fehlt (20270105 noch nicht da): bricht ab, ohne etwas zu ändern
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (Voraussetzung fehlt):'
\i supabase/migrations/20270106120000_karten_motive_sakura.sql
\set ON_ERROR_STOP on
do $$ begin
  if to_regprocedure('public.card_backgrounds()') is not null or public.card_look_options()->'font' ? 'mincho' then
    raise exception 'ohne Voraussetzung darf nichts geändert werden';
  end if;
end $$;

\i supabase/migrations/20270105120000_aussehen_aufbau_ebenen.sql
-- darf mehrfach laufen
\i supabase/migrations/20270106120000_karten_motive_sakura.sql
\i supabase/migrations/20270106120000_karten_motive_sakura.sql

-- 1 = Free, 2 = Plus (kein Paket), 3 = Free mit Gestaltungspaket, 4 = Paket, Karte nicht öffentlich
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id, plan, is_premium) values ('00000000-0000-0000-0000-000000000001','Free',false),
  ('00000000-0000-0000-0000-000000000002','Pro',true), ('00000000-0000-0000-0000-000000000003','Free',false),
  ('00000000-0000-0000-0000-000000000004','Free',false);
insert into public.waitlist_cards(user_id, handle, name, is_public) values ('00000000-0000-0000-0000-000000000001','free','Free',true),
  ('00000000-0000-0000-0000-000000000002','plus','Plus',true), ('00000000-0000-0000-0000-000000000003','pack','Pack',true),
  ('00000000-0000-0000-0000-000000000004','privat','Privat',false);
insert into public.design_unlocks(user_id, design, reason) values ('00000000-0000-0000-0000-000000000003', 'gestaltung', 'Test'),
  ('00000000-0000-0000-0000-000000000004', 'gestaltung', 'Test');

-- ---------- 1) Hintergründe: alle 157 bisherigen plus die drei Sakura-Motive mit ihrer Stufe ----------
do $$ declare n int; begin
  select count(*) into n from public.card_backgrounds();
  if n <> 160 then raise exception 'card_backgrounds: 160 erwartet, % gefunden', n; end if;
  if (select count(distinct bg) from public.card_backgrounds()) <> 160 then raise exception 'card_backgrounds: doppelte Einträge'; end if;
  if (select jsonb_object_agg(bg, tier) from public.card_backgrounds() where bg like 'm-sakura-%')
     <> '{"m-sakura-yoru":"paid","m-sakura-washi":"free","m-sakura-mizu":"paid"}'::jsonb then
    raise exception 'Sakura-Motive oder Stufen falsch';
  end if;
  -- Stichproben aus allen Vorgängern
  if (select count(*) from public.card_backgrounds() where (bg, tier) in (('none','free'), ('mythos','mythic'), ('bild','paid'),
      ('m-sakura','paid'), ('m-chrom','trust4'), ('m-x-ursprung','mythic'), ('m-l-zen','free'))) <> 7 then
    raise exception 'bisherige Hintergründe verändert';
  end if;
end $$;

-- ---------- 2) Schrift mincho: frei, alles andere unverändert ----------
do $$ declare o jsonb := public.card_look_options(); begin
  if o->'font' <> '{"sans":"free","serif":"free","display":"pack","mono":"pack","rounded":"pack","mincho":"free"}'::jsonb then
    raise exception 'font-Optionen falsch: %', o->'font';
  end if;
  if o->'layout' <> '{"standard":"free","karte":"pack","portfolio":"pack","magazin":"pack","buehne":"pack"}'::jsonb
     or o->'overlay' <> '{"none":"free","snow":"pack","stardust":"pack","grain":"pack","rain":"pack","fireflies":"pack","scanlines":"pack"}'::jsonb
     or o->'cursor' <> '{"default":"free","dot":"pack","ring":"pack","glow":"pack"}'::jsonb
     or o->'avatar' <> '{"circle":"free","rounded":"free","square":"free","hexagon":"pack","blob":"pack","star":"pack"}'::jsonb
     or o->'fx' <> '{"none":"free","gradient":"pack","shimmer":"pack","glow":"pack","type":"pack"}'::jsonb then
    raise exception 'andere Optionen verändert: %', o;
  end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"font":"mincho"}');
  if v->'look' <> '{"font":"mincho"}'::jsonb then raise exception 'Free: mincho muss bleiben: %', v->'look'; end if;
  v := public.save_my_card_look('{"font":"Mincho"}');
  if v->'look' <> '{}'::jsonb then raise exception 'ungültige Schreibweise muss weg: %', v->'look'; end if;
end $$;
reset role;

-- ---------- 3) Mitgliederliste: look = get_card_look bei öffentlicher Karte ----------
update public.waitlist_cards set look = '{"font":"mincho","still":true,"layout":"portfolio","frame":"code.rahmen.kb-goldfaden","deco":"code.deko.kb-orbit","plate":"x","frames":{"card":"code.rahmen.kb-girlande"}}';
set role anon;
do $$ declare v jsonb; r jsonb; begin
  v := public.get_member_cards();
  if jsonb_array_length(v) <> 4 then raise exception '4 Karten erwartet: %', v; end if;
  for r in select * from jsonb_array_elements(v) loop
    if r->>'handle' in ('free', 'plus', 'pack') then
      if r->'look' is distinct from public.get_card_look(r->>'handle') then
        raise exception 'Liste/%: look muss get_card_look entsprechen: % / %', r->>'handle', r->'look', public.get_card_look(r->>'handle');
      end if;
    end if;
    if not (r ?& array['user_id','handle','name','role','level','skills','hours','mode','city','looking','pitch','link','design',
        'is_verified','is_admin','is_beta_tester','is_creator','is_premium','banner_path','avatar_path']) then
      raise exception 'Liste: Felder fehlen: %', r;
    end if;
  end loop;
  select x into r from jsonb_array_elements(v) x where x->>'handle' = 'pack';
  if r->'look'->>'frame' <> 'code.rahmen.kb-goldfaden' or r->'look'->>'layout' <> 'portfolio' then raise exception 'Paket: voller Look erwartet: %', r->'look'; end if;
  select x into r from jsonb_array_elements(v) x where x->>'handle' = 'plus';
  if r->'look' <> '{"font":"mincho","still":true}'::jsonb then raise exception 'ohne Paket: nur freie Werte: %', r->'look'; end if;
  -- nicht öffentlich: wie bisher nur deco, plate, still
  select x into r from jsonb_array_elements(v) x where x->>'handle' = 'privat';
  if r->'look' <> '{"deco":"code.deko.kb-orbit","plate":"x","still":true}'::jsonb then raise exception 'nicht öffentlich: nur deco/plate/still: %', r->'look'; end if;
  if public.get_card_look('privat') is not null then raise exception 'get_card_look darf die private Karte nicht liefern'; end if;
end $$;
reset role;
-- nicht öffentlich ohne Paket: kein look
update public.design_unlocks set revoked_at = now() where user_id = '00000000-0000-0000-0000-000000000004';
set role anon;
do $$ declare r jsonb; begin
  select x into r from jsonb_array_elements(public.get_member_cards()) x where x->>'handle' = 'privat';
  if r ? 'look' then raise exception 'privat ohne Paket: kein look erwartet: %', r->'look'; end if;
end $$;
reset role;
update public.design_unlocks set revoked_at = null where user_id = '00000000-0000-0000-0000-000000000004';
-- Rechte wie bisher
do $$ begin
  if not has_function_privilege('anon', 'public.get_member_cards()', 'execute') or not has_function_privilege('authenticated', 'public.get_member_cards()', 'execute') then
    raise exception 'get_member_cards: anon/authenticated müssen ausführen dürfen';
  end if;
  if (select prosecdef from pg_proc where oid = 'public.get_member_cards()'::regprocedure) is not true then raise exception 'get_member_cards: security definer erwartet'; end if;
end $$;

-- ---------- 4) Eigener Look für die App ----------
do $$ begin
  if has_function_privilege('anon', 'public.get_my_card_look_clean()', 'execute') then raise exception 'get_my_card_look_clean: anon darf nicht'; end if;
  if not has_function_privilege('authenticated', 'public.get_my_card_look_clean()', 'execute') then raise exception 'get_my_card_look_clean: authenticated muss'; end if;
  if has_function_privilege('anon', 'public.service_get_card_look(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.service_get_card_look(uuid)', 'execute') then
    raise exception 'service_get_card_look: nur service_role';
  end if;
  if not has_function_privilege('service_role', 'public.service_get_card_look(uuid)', 'execute') then raise exception 'service_get_card_look: service_role muss'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $$ declare v jsonb; begin
  v := public.get_my_card_look_clean();
  if v->>'frame' <> 'code.rahmen.kb-goldfaden' or v->'frames'->>'card' <> 'code.rahmen.kb-girlande' or v->>'font' <> 'mincho' then
    raise exception 'eigener Look (privat, mit Paket) unvollständig: %', v;
  end if;
  -- authenticated darf die Service-Funktion nicht (auch nicht über Rechte hinweg)
  begin
    perform public.service_get_card_look('00000000-0000-0000-0000-000000000003');
    raise exception 'service_get_card_look darf für authenticated nicht laufen';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ begin
  if public.get_my_card_look_clean() <> '{"font":"mincho","still":true}'::jsonb then raise exception 'Plus ohne Paket: nur freie Werte: %', public.get_my_card_look_clean(); end if;
end $$;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  begin perform public.get_my_card_look_clean(); raise exception 'ohne Anmeldung muss abbrechen';
  exception when sqlstate '28000' then null; end;
end $$;
reset role;
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ declare v jsonb; begin
  v := public.service_get_card_look('00000000-0000-0000-0000-000000000004');
  if v->>'deco' <> 'code.deko.kb-orbit' or v->>'layout' <> 'portfolio' then raise exception 'Service: Look privat mit Paket: %', v; end if;
  if public.service_get_card_look('00000000-0000-0000-0000-000000000002') <> '{"font":"mincho","still":true}'::jsonb then raise exception 'Service: ohne Paket nur frei'; end if;
  if public.service_get_card_look('00000000-0000-0000-0000-0000000000ff') <> '{}'::jsonb then raise exception 'Service: ohne Karte leer'; end if;
end $$;
-- service_role-Rolle ohne Service-Anspruch: abgelehnt
select set_config('request.jwt.claim.role','authenticated',false);
do $$ begin
  begin perform public.service_get_card_look('00000000-0000-0000-0000-000000000004'); raise exception 'ohne Service-Anspruch muss abbrechen';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select 'karten_motive_sakura: alle Tests bestanden' as ergebnis;
