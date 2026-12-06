-- Aussehen, Gestaltungspaket, Warteliste und eigene Domain der Seite xyntal.com/name
-- (Migrationen 20261228120000_seite_aussehen_gestaltungspaket.sql und 20261229120000_seite_warteliste_domain.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/seite_aussehen_warteliste_domain.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs wie in Supabase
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
  banned boolean default false, banned_until timestamptz);
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid, handle text, name text, is_public boolean default true);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
-- aus 20261111120000_design_unlocks.sql (nur die Tabellen)
create table public.design_unlocks (user_id uuid not null, design text not null, granted_by uuid, reason text,
  created_at timestamptz not null default now(), revoked_at timestamptz, revoked_by uuid, revoke_seen boolean not null default false,
  primary key (user_id, design));
create table public.design_unlock_log (id bigint generated always as identity primary key, admin_id uuid, user_id uuid not null,
  design text not null, action text not null, reason text, created_at timestamptz not null default now());

\i supabase/migrations/20261228120000_seite_aussehen_gestaltungspaket.sql
\i supabase/migrations/20261229120000_seite_warteliste_domain.sql
-- dürfen mehrfach laufen
\i supabase/migrations/20261228120000_seite_aussehen_gestaltungspaket.sql
\i supabase/migrations/20261229120000_seite_warteliste_domain.sql

-- 1 = Free, 2 = Paid, 3 = Free mit Gestaltungspaket, 4 = Business
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id, plan, is_premium) values ('00000000-0000-0000-0000-000000000001','Free',false),
  ('00000000-0000-0000-0000-000000000002','Pro',true), ('00000000-0000-0000-0000-000000000003','Free',false),
  ('00000000-0000-0000-0000-000000000004','Business',true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001','free','Free'),
  ('00000000-0000-0000-0000-000000000002','paid','Paid'), ('00000000-0000-0000-0000-000000000003','pack','Pack'),
  ('00000000-0000-0000-0000-000000000004','firma','Firma');

-- ---------- Aussehen ----------
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"font":"mono","fx":"glow","avatar":"square","cursor":"dot","wl":true,"wl_text":"Sei dabei","evil":"x"}');
  if v->'look' <> '{"avatar":"square","wl":true,"wl_text":"Sei dabei"}'::jsonb then raise exception 'free must keep only free values: %', v->'look'; end if;
  if (v->>'allowed')::boolean then raise exception 'free must not be allowed'; end if;
end $$;
do $$ begin
  perform public.save_my_card_look('{"music":"x.mp3"}');
  raise exception 'music without own confirmation must fail';
exception when sqlstate '22023' then null; end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look(jsonb_build_object('font','mono','fx','glow','avatar','star','cursor','ring',
         'music','00000000-0000-0000-0000-000000000002/11111111-1111-1111-1111-111111111111.mp3','music_own','true','music_title','Mein Song'));
  if v->'look'->>'font' <> 'mono' or v->'look'->>'music_title' <> 'Mein Song' then raise exception 'paid must keep pack values: %', v; end if;
  -- fremder Ordner wird verworfen
  v := public.save_my_card_look(jsonb_build_object('music','00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.mp3','music_own','true'));
  if v->'look' ? 'music' then raise exception 'foreign music path must be dropped'; end if;
  perform public.save_my_card_look('{"font":"display","fx":"type"}');
end $$;
reset role;

-- Paket über den App-Server
do $$ begin
  set local role authenticated;
  perform public.service_grant_design_pack('00000000-0000-0000-0000-000000000003');
  raise exception 'authenticated must not grant the pack';
exception when insufficient_privilege then null; end $$;
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
select public.service_grant_design_pack('00000000-0000-0000-0000-000000000003');
select public.service_grant_design_pack('00000000-0000-0000-0000-000000000003');
reset role;
select set_config('request.jwt.claim.role','',false);
do $$ begin
  if (select count(*) from public.design_unlock_log where user_id = '00000000-0000-0000-0000-000000000003') <> 1 then
    raise exception 'grant twice must log once';
  end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ declare v jsonb; begin
  v := public.save_my_card_look('{"font":"rounded","cursor":"glow"}');
  if not (v->>'pack')::boolean or v->'look'->>'font' <> 'rounded' then raise exception 'pack must unlock: %', v; end if;
end $$;
reset role;

-- Öffentlich: Paket-Werte verschwinden, wenn die Freischaltung endet
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
select public.service_revoke_design_pack('00000000-0000-0000-0000-000000000003');
reset role;
select set_config('request.jwt.claim.role','',false);
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare v jsonb; begin
  v := public.get_card_look('pack');
  if v ? 'font' then raise exception 'revoked pack must hide pack values: %', v; end if;
  v := public.get_card_look('paid');
  if v->>'font' <> 'display' then raise exception 'paid look wrong: %', v; end if;
end $$;
reset role;

-- Upload-Regel Musik
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ begin
  insert into storage.objects(bucket_id, name, metadata) values ('card-audio', '00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.mp3', '{"size":1000}');
  raise exception 'free must not upload music';
exception when insufficient_privilege then null; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
insert into storage.objects(bucket_id, name, metadata) values ('card-audio', '00000000-0000-0000-0000-000000000002/11111111-1111-1111-1111-111111111111.mp3', '{"size":1000}');
do $$ begin
  insert into storage.objects(bucket_id, name, metadata) values ('card-audio', '00000000-0000-0000-0000-000000000001/22222222-1111-1111-1111-111111111111.mp3', '{"size":1000}');
  raise exception 'paid must not upload into foreign folder';
exception when insufficient_privilege then null; end $$;
reset role;

-- ---------- Warteliste ----------
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ declare v jsonb; t uuid; begin
  v := public.service_card_waitlist_join('paid', 'a@example.com');
  if v->>'state' <> 'closed' then raise exception 'waitlist off must be closed: %', v; end if;
  v := public.service_card_waitlist_join('free', 'kein-mail');
  if v->>'state' <> 'invalid' then raise exception 'invalid email: %', v; end if;
  v := public.service_card_waitlist_join('free', 'A@Example.com');
  if v->>'state' <> 'pending' or v->>'text' <> 'Sei dabei' then raise exception 'join failed: %', v; end if;
  t := (v->>'token')::uuid;
  if public.service_card_waitlist_confirm(t) <> 'free' then raise exception 'confirm failed'; end if;
  v := public.service_card_waitlist_join('free', 'a@example.com');
  if v->>'state' <> 'already' then raise exception 'second join must say already: %', v; end if;
  v := public.service_card_waitlist_join('free', 'b@example.com');
  if public.service_card_waitlist_leave((v->>'token')::uuid) <> 'free' then raise exception 'leave failed'; end if;
  if public.service_card_waitlist_confirm(gen_random_uuid()) is not null then raise exception 'unknown token must give null'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.role','',false);
set role anon;
do $$ begin
  perform public.service_card_waitlist_join('free', 'x@example.com');
  raise exception 'anon must not join directly';
exception when insufficient_privilege then null; end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare v jsonb; begin
  v := public.get_my_card_waitlist();
  if jsonb_array_length(v->'entries') <> 1 or v->'entries'->0->>'email' <> 'a@example.com' or (v->>'limit')::int <> 100 then
    raise exception 'own waitlist wrong: %', v;
  end if;
  perform public.delete_my_card_waitlist_entry((v->'entries'->0->>'id')::bigint);
  if jsonb_array_length(public.get_my_card_waitlist()->'entries') <> 0 then raise exception 'delete failed'; end if;
end $$;

-- ---------- Eigene Domain ----------
do $$ begin
  perform public.set_my_card_domain('meine.de');
  raise exception 'free must not set a domain';
exception when insufficient_privilege then null; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$ declare v jsonb; begin
  begin perform public.set_my_card_domain('shop.xyntal.com'); raise exception 'xyntal domain must fail';
  exception when sqlstate '22023' then null; end;
  v := public.set_my_card_domain('https://Firma.Example/pfad');
  if v->'domain'->>'domain' <> 'firma.example' or v->'domain'->>'token' !~ '^xyntal-verify=' then raise exception 'set domain: %', v; end if;
end $$;
reset role;
set role anon;
do $$ begin
  if public.resolve_card_domain('firma.example') is not null then raise exception 'unverified must not resolve'; end if;
end $$;
reset role;
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ begin
  if (public.service_card_domain_of('00000000-0000-0000-0000-000000000004')->>'domain') <> 'firma.example' then raise exception 'domain_of'; end if;
  if not public.service_verify_card_domain('00000000-0000-0000-0000-000000000004', 'firma.example') then raise exception 'verify failed'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.role','',false);
set role anon;
do $$ begin
  if public.resolve_card_domain('FIRMA.example') <> 'firma' then raise exception 'verified must resolve'; end if;
end $$;
reset role;
update public.profiles set plan = 'Free', is_premium = false where id = '00000000-0000-0000-0000-000000000004';
set role anon;
do $$ begin
  if public.resolve_card_domain('firma.example') is not null then raise exception 'expired plan must not resolve'; end if;
end $$;
reset role;

\echo 'PASS: seite_aussehen_warteliste_domain'
