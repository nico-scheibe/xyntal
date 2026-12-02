-- Website-Admin nur mit 2FA (Migration 20261205130000_admin_nur_mit_2fa.sql, mit 20261205120000_geraet_merken.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/admin_nur_mit_2fa.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

create schema auth;
create table auth.users(id uuid primary key, email text, email_change text default '', encrypted_password text);
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text, secret text);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema extensions to anon, authenticated;
create table public.profiles(id uuid primary key, is_admin boolean not null default false, banned boolean not null default false, banned_until timestamptz);
-- wie 20261103180000_website_ban.sql
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;

\i supabase/migrations/20261205120000_geraet_merken.sql
\i supabase/migrations/20261205130000_admin_nur_mit_2fa.sql
\i supabase/migrations/20261205130000_admin_nur_mit_2fa.sql

-- a: Admin mit 2FA · b: Admin ohne 2FA · c: Mitglied mit 2FA · d: gesperrter Admin mit 2FA
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.profiles (id, is_admin, banned) values
  ('00000000-0000-0000-0000-00000000000a', true, false), ('00000000-0000-0000-0000-00000000000b', true, false),
  ('00000000-0000-0000-0000-00000000000c', false, false), ('00000000-0000-0000-0000-00000000000d', true, true);
insert into auth.mfa_factors (user_id, status, secret) values
  ('00000000-0000-0000-0000-00000000000a', 'verified', 's'), ('00000000-0000-0000-0000-00000000000c', 'verified', 's'),
  ('00000000-0000-0000-0000-00000000000d', 'verified', 's'),
  ('00000000-0000-0000-0000-00000000000b', 'unverified', 's');  -- angefangen, nie bestätigt: zählt nicht

create function pg_temp.admin(p_user text, p_aal text, p_session text default '10000000-0000-0000-0000-000000000001') returns boolean language plpgsql as $$
declare r boolean;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'session_id', p_session, 'aal', p_aal,
    'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', floor(extract(epoch from now())))))::text, false);
  set role authenticated;
  r := public.is_admin();
  reset role;
  return r;
end $$;
create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FEHLER: %', msg; end if; end $$;

do $$ begin
  perform pg_temp.check(pg_temp.admin('00000000-0000-0000-0000-00000000000a', 'aal2'), 'Admin mit 2FA und Code ist kein Admin');
  perform pg_temp.check(not pg_temp.admin('00000000-0000-0000-0000-00000000000a', 'aal1'), 'Admin mit 2FA ohne Code ist Admin');
  perform pg_temp.check(not pg_temp.admin('00000000-0000-0000-0000-00000000000b', 'aal1'), 'Admin ohne 2FA ist Admin (aal1)');
  perform pg_temp.check(not pg_temp.admin('00000000-0000-0000-0000-00000000000b', 'aal2'), 'Admin ohne 2FA ist Admin (aal2)');
  perform pg_temp.check(not pg_temp.admin('00000000-0000-0000-0000-00000000000c', 'aal2'), 'Mitglied ist Admin');
  perform pg_temp.check(not pg_temp.admin('00000000-0000-0000-0000-00000000000d', 'aal2'), 'gesperrter Admin ist Admin');
  perform pg_temp.check(pg_temp.admin('00000000-0000-0000-0000-00000000000e', 'aal2') is false, 'ohne Profil nicht false');
end $$;

-- Gemerktes Gerät zählt wie der Code
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'session_id', '10000000-0000-0000-0000-000000000001', 'aal', 'aal2',
  'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', floor(extract(epoch from now())))))::text, false);
set role authenticated;
select (public.trust_this_device()) ->> 'token' as token \gset
reset role;
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'session_id', '10000000-0000-0000-0000-000000000002', 'aal', 'aal1')::text, false);
set role authenticated;
select public.use_trusted_device(:'token') as eingeloest \gset
reset role;
do $$ begin
  perform pg_temp.check(pg_temp.admin('00000000-0000-0000-0000-00000000000a', 'aal1', '10000000-0000-0000-0000-000000000002'), 'gemerktes Gerät gibt keinen Admin');
end $$;

-- 2FA aus: kein Admin mehr, auch nicht in der Sitzung mit Code
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  perform pg_temp.check(not pg_temp.admin('00000000-0000-0000-0000-00000000000a', 'aal2'), 'Admin nach 2FA aus noch Admin');
end $$;

\echo 'admin_nur_mit_2fa: alles grün'
