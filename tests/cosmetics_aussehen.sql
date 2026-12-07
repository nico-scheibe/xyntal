-- Profil-Designs (Cosmetics) im Aussehen der Karte (Migration 20270102120000_cosmetics_aussehen.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/cosmetics_aussehen.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs wie in tests/seite_aussehen_warteliste_domain.sql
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
-- für get_member_cards (20261204120000, 20261113130000)
create function public.card_contact_hidden(u uuid) returns boolean language sql stable as $$ select false $$;
create function public.age_ok(u uuid) returns boolean language sql stable as $$ select true $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
-- aus 20261111120000_design_unlocks.sql (nur die Tabellen)
create table public.design_unlocks (user_id uuid not null, design text not null, granted_by uuid, reason text,
  created_at timestamptz not null default now(), revoked_at timestamptz, revoked_by uuid, revoke_seen boolean not null default false,
  primary key (user_id, design));
create table public.design_unlock_log (id bigint generated always as identity primary key, admin_id uuid, user_id uuid not null,
  design text not null, action text not null, reason text, created_at timestamptz not null default now());

\i supabase/migrations/20261228120000_seite_aussehen_gestaltungspaket.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
-- darf mehrfach laufen
\i supabase/migrations/20270102120000_cosmetics_aussehen.sql
\i supabase/migrations/20270102120000_cosmetics_aussehen.sql

-- Genau ein Constraint auf look, gleicher Name, Grenze 2400
do $$ begin
  if (select count(*) from pg_constraint where conrelid = 'public.waitlist_cards'::regclass and contype = 'c'
        and pg_get_constraintdef(oid) like '%octet_length%') <> 1 then raise exception 'genau ein look-Constraint erwartet'; end if;
  if pg_get_constraintdef((select oid from pg_constraint where conname = 'waitlist_cards_look_check')) not like '%<= 2400%' then
    raise exception 'waitlist_cards_look_check muss 2400 Bytes erlauben';
  end if;
end $$;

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

-- Ein vollständiger Look mit allen Cosmetics
create temp table xlook(l jsonb);
insert into xlook values ($j${"font":"mono","fx":"glow","avatar":"square","cursor":"dot","wl":true,"wl_text":"Sei dabei",
  "deco":"neon-wings","frame":"gold.1","plate":"x","effect":"snow-fall","bubble":"b2","banner":"sunset","theme":"dark.v2",
  "frames":{"card":"holo","profile":"ring-3","nameplate":"chrome","message":"glass","banner":"wave","page":"grid.v1"}}$j$);
grant select on xlook to authenticated, anon;

set role authenticated;

-- ---------- 1) Mit Paket bleiben gültige Werte erhalten ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look((select l from xlook));
  if v->'look' <> (select l from xlook) then raise exception 'Paket: alles muss bleiben: %', v->'look'; end if;
  if not (v->>'allowed')::boolean then raise exception 'Paket muss allowed sein'; end if;
end $$;
-- Admin ebenso
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look((select l from xlook));
  if v->'look' <> (select l from xlook) then raise exception 'Admin: alles muss bleiben: %', v->'look'; end if;
end $$;

-- ---------- 2) Ohne Paket fallen sie weg (auch mit Plus) ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look((select l from xlook));
  if v->'look' <> '{"avatar":"square","wl":true,"wl_text":"Sei dabei"}'::jsonb then raise exception 'Plus: Cosmetics müssen weg: %', v->'look'; end if;
  if (v->>'allowed')::boolean then raise exception 'Plus darf nicht allowed sein'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look((select l from xlook));
  if v->'look' <> '{"avatar":"square","wl":true,"wl_text":"Sei dabei"}'::jsonb then raise exception 'Free: Cosmetics müssen weg: %', v->'look'; end if;
end $$;

-- ---------- 3) Ungültige Kennungen fallen weg ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look(jsonb_build_object(
    'deco', 'Neon',                       -- Großbuchstaben
    'frame', 'gold ring',                 -- Leerzeichen
    'plate', '</script>',                 -- HTML
    'effect', repeat('a', 49),            -- 49 Zeichen
    'bubble', 5,                          -- Zahl statt Text
    'banner', '-start',                   -- falsches erstes Zeichen
    'theme', E'ok\n',                     -- Zeilenumbruch
    'frames', jsonb_build_object('card', 'OK', 'profile', true, 'page', '<b>')));
  if v->'look' <> '{}'::jsonb then raise exception 'ungültige Kennungen müssen weg: %', v->'look'; end if;
  -- Grenzfälle: genau 48 Zeichen geht, 'none' = nichts, frames als Text/Liste wird verworfen
  v := public.save_my_card_look(jsonb_build_object('effect', repeat('a', 48), 'deco', 'none', 'frame', '7', 'frames', 'holo'));
  if v->'look' <> jsonb_build_object('effect', repeat('a', 48), 'frame', '7') then raise exception 'Grenzfälle falsch: %', v->'look'; end if;
  v := public.save_my_card_look('{"frames":["holo"]}');
  if v->'look' <> '{}'::jsonb then raise exception 'frames als Liste muss weg: %', v->'look'; end if;
end $$;

-- ---------- 4) Unbekannte frames-Schlüssel fallen weg, 'none' in frames bleibt („Ohne Rahmen“) ----------
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"frames":{"card":"holo","avatar":"x","evil":"y","page":"none","message":"glass"}}');
  if v->'look' <> '{"frames":{"card":"holo","page":"none","message":"glass"}}'::jsonb then raise exception 'frames falsch: %', v->'look'; end if;
  v := public.save_my_card_look('{"frames":{"evil":"y","avatar":"none"}}');
  if v->'look' <> '{}'::jsonb then raise exception 'leeres frames muss weg: %', v->'look'; end if;
  -- Ohne Rahmen auf der Karte trotz Standard-Rahmen; in den Einzel-Plätzen bleibt 'none' = weglassen
  v := public.save_my_card_look('{"frame":"holo","deco":"none","frames":{"card":"none","nameplate":"none"}}');
  if v->'look' <> '{"frame":"holo","frames":{"card":"none","nameplate":"none"}}'::jsonb then raise exception 'frames none falsch: %', v->'look'; end if;
end $$;

-- ---------- 5) Alte Schlüssel wie vorher ----------
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"font":"mono","fx":"bogus","avatar":"blob","cursor":"ring","evil":"x",
    "music":"00000000-0000-0000-0000-000000000003/11111111-1111-1111-1111-111111111111.mp3","music_own":true,"music_title":"Mein Song"}');
  if v->'look' <> '{"font":"mono","avatar":"blob","cursor":"ring","music":"00000000-0000-0000-0000-000000000003/11111111-1111-1111-1111-111111111111.mp3","music_own":true,"music_title":"Mein Song"}'::jsonb then
    raise exception 'Paket: alte Schlüssel falsch: %', v->'look';
  end if;
  -- fremder Ordner für Musik geht nicht
  v := public.save_my_card_look('{"music":"00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.mp3","music_own":true}');
  if v->'look' <> '{}'::jsonb then raise exception 'fremde Musik muss weg: %', v->'look'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"font":"serif","fx":"glow","avatar":"hexagon","cursor":"default","wl":true,"wl_text":"  Hallo  "}');
  if v->'look' <> '{"font":"serif","cursor":"default","wl":true,"wl_text":"Hallo"}'::jsonb then raise exception 'Free: alte Schlüssel falsch: %', v->'look'; end if;
  begin
    perform public.save_my_card_look('{"music":"x.mp3"}');
    raise exception 'music_own fehlt: Fehler erwartet';
  exception when sqlstate '22023' then null;
  end;
end $$;

-- ---------- 6) get_card_look eines fremden Nutzers ----------
reset role;
-- Plus-Konto hat Cosmetics gespeichert (z. B. aus der Zeit vor der Regel): öffentlich nicht sichtbar
update public.waitlist_cards set look = (select l from xlook) where handle = 'plus';
update public.waitlist_cards set look = (select l from xlook) where handle = 'pack';
set role anon;
do $$ declare v jsonb; begin
  v := public.get_card_look('plus');
  if v <> '{"avatar":"square","wl":true,"wl_text":"Sei dabei"}'::jsonb then raise exception 'anon/Plus: Cosmetics müssen weg: %', v; end if;
  v := public.get_card_look('pack');
  if v <> (select l from xlook) then raise exception 'anon/Paket: Cosmetics müssen bleiben: %', v; end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.get_card_look('plus');
  if v ?| array['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme', 'frames'] then raise exception 'fremd ohne Paket: Cosmetics sichtbar: %', v; end if;
end $$;
-- ---------- 6b) Ohne Bewegung (still): frei, nur boolean true ----------
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"still":true,"deco":"neon-wings"}');
  if v->'look' <> '{"still":true}'::jsonb then raise exception 'Free: still muss bleiben, deco weg: %', v->'look'; end if;
  foreach v in array array['{"still":"true"}', '{"still":false}', '{"still":1}', '{"still":null}', '{"still":[true]}']::jsonb[] loop
    if (public.save_my_card_look(v))->'look' <> '{}'::jsonb then raise exception 'still nur als true: %', v; end if;
  end loop;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"still":true,"effect":"snow-fall"}');
  if v->'look' <> '{"still":true,"effect":"snow-fall"}'::jsonb then raise exception 'Paket: still + Effekt: %', v->'look'; end if;
end $$;

-- ---------- 6c) Mitgliederliste: look nur mit Paket, nur deco/plate/still ----------
reset role;
update public.waitlist_cards set look = (select l from xlook) || '{"still":true}' where handle in ('plus', 'pack', 'admin');
update public.waitlist_cards set look = '{"still":true,"font":"serif"}' where handle = 'free';
set role anon;
do $$ declare v jsonb; r jsonb; begin
  v := public.get_member_cards();
  if jsonb_array_length(v) <> 4 then raise exception 'Mitgliederliste: 4 Karten erwartet: %', v; end if;
  for r in select * from jsonb_array_elements(v) loop
    if r->>'handle' in ('pack', 'admin') then
      if r->'look' <> '{"deco":"neon-wings","plate":"x","still":true}'::jsonb then raise exception 'Liste/%: nur deco, plate, still: %', r->>'handle', r->'look'; end if;
    elsif r ? 'look' then
      raise exception 'Liste/% ohne Paket: kein look erwartet: %', r->>'handle', r->'look';
    end if;
    -- Felder wie bisher
    if not (r ?& array['user_id','handle','name','role','level','skills','hours','mode','city','looking','pitch','link','design',
        'is_verified','is_admin','is_beta_tester','is_creator','is_premium','banner_path','avatar_path']) then
      raise exception 'Liste: Felder fehlen: %', r;
    end if;
    if (select count(*) from jsonb_object_keys(r)) > 20 + (case when r ? 'look' then 1 else 0 end) then raise exception 'Liste: zu viele Felder: %', r; end if;
  end loop;
end $$;
reset role;
-- Paket nur mit Effekt/Thema: kein look in der Liste
update public.waitlist_cards set look = '{"effect":"snow-fall","theme":"dark.v2","frames":{"card":"holo"}}' where handle = 'pack';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare r jsonb; begin
  select x into r from jsonb_array_elements(public.get_member_cards()) x where x->>'handle' = 'pack';
  if r ? 'look' then raise exception 'Liste/pack ohne deco/plate/still: kein look erwartet: %', r->'look'; end if;
end $$;
reset role;
-- Paket zurückgenommen: kein look mehr
update public.waitlist_cards set look = (select l from xlook) where handle = 'pack';
update public.design_unlocks set revoked_at = now() where user_id = '00000000-0000-0000-0000-000000000003';
set role anon;
do $$ declare r jsonb; begin
  select x into r from jsonb_array_elements(public.get_member_cards()) x where x->>'handle' = 'pack';
  if r ? 'look' then raise exception 'Liste nach Rücknahme: kein look erwartet: %', r->'look'; end if;
end $$;
reset role;
update public.design_unlocks set revoked_at = null where user_id = '00000000-0000-0000-0000-000000000003';
-- Rechte wie bisher
do $$ begin
  if not has_function_privilege('anon', 'public.get_member_cards()', 'execute') or not has_function_privilege('authenticated', 'public.get_member_cards()', 'execute') then
    raise exception 'get_member_cards: anon/authenticated müssen ausführen dürfen';
  end if;
  if (select prosecdef from pg_proc where oid = 'public.get_member_cards()'::regprocedure) is not true then raise exception 'get_member_cards: security definer erwartet'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);

-- card_look_clean bleibt intern
do $$ begin
  begin
    perform public.card_look_clean('{}'::jsonb, '00000000-0000-0000-0000-000000000003', true);
    raise exception 'card_look_clean darf nicht aufrufbar sein';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- Paket zurückgenommen: Cosmetics verschwinden öffentlich
update public.design_unlocks set revoked_at = now() where user_id = '00000000-0000-0000-0000-000000000003';
set role anon;
do $$ declare v jsonb; begin
  v := public.get_card_look('pack');
  if v ?| array['deco', 'frames'] then raise exception 'nach Rücknahme noch sichtbar: %', v; end if;
end $$;
reset role;
update public.design_unlocks set revoked_at = null where user_id = '00000000-0000-0000-0000-000000000003';

-- ---------- 6d) Ohne Paket: gespeicherte Designs bleiben, nur Entfernen wirkt ----------
reset role;
update public.waitlist_cards set look = (select l from xlook) where handle = 'pack';
update public.design_unlocks set revoked_at = now() where user_id = '00000000-0000-0000-0000-000000000003';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; x jsonb := (select l from xlook); begin
  -- gleicher look + still: alle Designs bleiben gespeichert, still kommt dazu
  v := public.save_my_card_look(x || '{"still":true}');
  if (v->>'allowed')::boolean then raise exception 'ohne Paket darf allowed nicht gelten'; end if;
  if v->'look' <> x - 'font' - 'fx' - 'cursor' || '{"still":true}' then raise exception 'ohne Paket: Designs müssen bleiben: %', v->'look'; end if;
  -- Entfernen eines Teils (deco fehlt, deco 'none', frames.page fehlt) wirkt
  v := public.save_my_card_look((x - 'deco' - 'frames') || jsonb_build_object('plate', 'none',
    'frames', (x->'frames') - 'page') || '{"still":true}');
  if v->'look' ? 'deco' or v->'look' ? 'plate' or v->'look'->'frames' ? 'page' then raise exception 'ohne Paket: Entfernen muss wirken: %', v->'look'; end if;
  if v->'look'->>'frame' <> 'gold.1' or v->'look'->'frames'->>'card' <> 'holo' then raise exception 'ohne Paket: Rest muss bleiben: %', v->'look'; end if;
  -- Setzen oder Ändern wirkt nicht: neues deco, anderer Rahmen, neuer frames-Bereich
  v := public.save_my_card_look((v->'look') || jsonb_build_object('deco', 'neu', 'frame', 'anders',
    'frames', (v->'look'->'frames') || '{"page":"grid.v2","card":"anders"}'));
  if v->'look' ? 'deco' then raise exception 'ohne Paket: neues deco darf nicht gespeichert werden: %', v->'look'; end if;
  if v->'look'->>'frame' <> 'gold.1' then raise exception 'ohne Paket: Rahmen darf sich nicht ändern: %', v->'look'; end if;
  if v->'look'->'frames' ? 'page' or v->'look'->'frames'->>'card' <> 'holo' then raise exception 'ohne Paket: frames dürfen sich nicht ändern: %', v->'look'; end if;
  -- still bleibt frei (aus und wieder an), Designs bleiben dabei
  v := public.save_my_card_look((v->'look') - 'still');
  if v->'look' ? 'still' or v->'look'->>'frame' <> 'gold.1' then raise exception 'ohne Paket: still aus: %', v->'look'; end if;
end $$;
-- öffentlich weiterhin nichts
set role anon;
do $$ declare v jsonb; begin
  v := public.get_card_look('pack');
  if v ?| array['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme', 'frames'] then raise exception 'ohne Paket öffentlich sichtbar: %', v; end if;
  if exists (select 1 from jsonb_array_elements(public.get_member_cards()) x where x->>'handle' = 'pack' and x ? 'look') then
    raise exception 'ohne Paket in der Liste sichtbar';
  end if;
end $$;
-- Paket wieder da: die behaltenen Designs sind wieder sichtbar
reset role;
update public.design_unlocks set revoked_at = null where user_id = '00000000-0000-0000-0000-000000000003';
set role anon;
do $$ declare v jsonb; begin
  v := public.get_card_look('pack');
  if v->>'frame' <> 'gold.1' or v->>'effect' <> 'snow-fall' or v->>'theme' <> 'dark.v2' or v->'frames'->>'card' <> 'holo'
     or v->'frames'->>'message' <> 'glass' then raise exception 'nach erneuter Freischaltung fehlen Designs: %', v; end if;
  if v ? 'deco' or v->'frames' ? 'page' then raise exception 'Entferntes darf nicht zurückkommen: %', v; end if;
end $$;
reset role;

-- ---------- 6e) Paket-Status fremder Konten nicht abfragbar; Musik-Upload prüft das eigene Paket ----------
do $$ begin
  if has_function_privilege('authenticated', 'public.card_look_allowed(uuid)', 'execute')
     or has_function_privilege('anon', 'public.card_look_allowed(uuid)', 'execute') then
    raise exception 'card_look_allowed darf für anon/authenticated nicht ausführbar sein';
  end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ begin
  begin
    perform public.card_look_allowed('00000000-0000-0000-0000-000000000003');
    raise exception 'card_look_allowed darf nicht aufrufbar sein';
  exception when insufficient_privilege then null;
  end;
  -- ohne Paket kein Upload
  begin
    insert into storage.objects(bucket_id, name, metadata) values ('card-audio', '00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.mp3', '{"size":1000}');
    raise exception 'Upload ohne Paket muss abgelehnt werden';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
insert into storage.objects(bucket_id, name, metadata) values ('card-audio', '00000000-0000-0000-0000-000000000003/11111111-1111-1111-1111-111111111111.mp3', '{"size":1000}');
reset role;
delete from storage.objects where bucket_id = 'card-audio';

-- ---------- 7) Größe: über 1200 geht jetzt, über 2400 nicht ----------
-- Größtmöglicher gesäuberter Look (alle Kennungen 48 Zeichen, lange Texte) passt
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; w text := repeat('w', 48); begin
  v := public.save_my_card_look(jsonb_build_object('font','rounded','fx','shimmer','avatar','hexagon','cursor','ring',
    'music','00000000-0000-0000-0000-000000000003/11111111-1111-1111-1111-111111111111.webm','music_own',true,'music_title',repeat('€', 60),
    'wl',true,'wl_text',repeat('€', 80),
    'deco',w,'frame',w,'plate',w,'effect',w,'bubble',w,'banner',w,'theme',w,
    'frames',jsonb_build_object('card',w,'profile',w,'nameplate',w,'message',w,'banner',w,'page',w)));
  if octet_length((v->'look')::text) <= 1200 then raise exception 'Test braucht Look über 1200 Bytes: %', octet_length((v->'look')::text); end if;
  if octet_length((v->'look')::text) > 2400 then raise exception 'gesäuberter Look zu groß'; end if;
  if (v->'look'->'frames'->>'page') <> w then raise exception 'großer Look nicht gespeichert'; end if;
end $$;
reset role;
do $$ begin
  begin
    update public.waitlist_cards set look = jsonb_build_object('x', repeat('a', 2400)) where handle = 'pack';
    raise exception 'Look über 2400 Bytes muss abgelehnt werden';
  exception when check_violation then null;
  end;
  begin
    update public.waitlist_cards set look = '[]'::jsonb where handle = 'pack';
    raise exception 'Look als Liste muss abgelehnt werden';
  exception when check_violation then null;
  end;
end $$;

-- ---------- 8) Ältere Migration erneut eingespielt: kein zweiter Constraint, Grenze bleibt 2400 ----------
-- (setzt card_look_clean / card_look_allowed auf den alten Stand zurück, deshalb ganz am Ende)
\i supabase/migrations/20261228120000_seite_aussehen_gestaltungspaket.sql
do $$ begin
  if (select count(*) from pg_constraint where conrelid = 'public.waitlist_cards'::regclass and contype = 'c'
        and pg_get_constraintdef(oid) like '%octet_length%') <> 1 then raise exception 'nach erneutem 20261228120000: genau ein look-Constraint erwartet'; end if;
  update public.waitlist_cards set look = jsonb_build_object('x', repeat('a', 2000)) where handle = 'pack';
end $$;

select 'cosmetics_aussehen: alle Tests bestanden' as ergebnis;
