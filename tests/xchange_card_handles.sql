-- Handle-Abfrage für den Discord-Nickname (Migration 20261204130000_xchange_card_handles.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/xchange_card_handles.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema auth;
create table auth.users(id uuid primary key);
create table auth.identities(provider text, provider_id text, user_id uuid);
grant usage on schema public to anon, authenticated;
create table public.profiles(
  id uuid primary key,
  plan text not null default 'Free',
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  banned boolean not null default false,
  banned_until timestamptz
);
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid unique,
  handle text, name text, is_public boolean not null default true);
create table public.member_birthdates(id uuid primary key, birthdate date not null);
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;
-- Wie age_ok (20261117120000) mit Geburtsdatum; Konten ohne Datum gelten hier als alt genug.
create function public.age_ok(p_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select p_id is not null and not exists (select 1 from public.member_birthdates b
    where b.id = p_id and b.birthdate > (current_date - interval '16 years')::date);
$$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

\i supabase/migrations/20261121120000_xchange_plans.sql
\i supabase/migrations/20261122120000_xchange_app_links.sql
\i supabase/migrations/20261202140000_xchange_plans_account.sql
\i supabase/migrations/20261204130000_xchange_card_handles.sql
\i supabase/migrations/20261204130000_xchange_card_handles.sql

insert into public.xchange_bot_keys (key_hash, label)
values (encode(sha256(convert_to('test-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test');

insert into public.profiles (id, status, banned, banned_until) values
  ('00000000-0000-0000-0000-000000000001', 'approved', false, null),                     -- öffentlich, Website
  ('00000000-0000-0000-0000-000000000002', 'approved', false, null),                     -- Karte ausgeblendet
  ('00000000-0000-0000-0000-000000000003', 'rejected', false, null),                     -- abgelehnt
  ('00000000-0000-0000-0000-000000000004', 'approved', true,  now() + interval '1 day'), -- gesperrt
  ('00000000-0000-0000-0000-000000000005', 'approved', true,  now() - interval '1 day'), -- Sperre abgelaufen
  ('00000000-0000-0000-0000-000000000006', 'approved', false, null),                     -- Karte ohne Handle
  ('00000000-0000-0000-0000-000000000007', 'approved', false, null),                     -- keine Karte
  ('00000000-0000-0000-0000-000000000008', 'approved', false, null),                     -- unter 16
  ('00000000-0000-0000-0000-000000000009', 'approved', false, null),                     -- nur App-Verknüpfung
  ('00000000-0000-0000-0000-000000000010', 'approved', false, null),                     -- App, Kennung hat auch Website (→ 1)
  ('00000000-0000-0000-0000-000000000011', 'approved', false, null);                     -- nur Google
insert into public.waitlist_cards (user_id, handle, is_public) values
  ('00000000-0000-0000-0000-000000000001', 'anna',  true),
  ('00000000-0000-0000-0000-000000000002', 'bernd', false),
  ('00000000-0000-0000-0000-000000000003', 'clara', true),
  ('00000000-0000-0000-0000-000000000004', 'dora',  true),
  ('00000000-0000-0000-0000-000000000005', 'emil',  true),
  ('00000000-0000-0000-0000-000000000006', null,    true),
  ('00000000-0000-0000-0000-000000000008', 'jung',  true),
  ('00000000-0000-0000-0000-000000000009', 'appi',  true),
  ('00000000-0000-0000-0000-000000000010', 'zweit', true),
  ('00000000-0000-0000-0000-000000000011', 'gugl',  true);
insert into public.member_birthdates values ('00000000-0000-0000-0000-000000000008', (current_date - interval '15 years')::date);
insert into auth.identities (provider, provider_id, user_id) values
  ('discord', '100000000000000001', '00000000-0000-0000-0000-000000000001'),
  ('discord', '100000000000000002', '00000000-0000-0000-0000-000000000002'),
  ('discord', '100000000000000003', '00000000-0000-0000-0000-000000000003'),
  ('discord', '100000000000000004', '00000000-0000-0000-0000-000000000004'),
  ('discord', '100000000000000005', '00000000-0000-0000-0000-000000000005'),
  ('discord', '100000000000000006', '00000000-0000-0000-0000-000000000006'),
  ('discord', '100000000000000007', '00000000-0000-0000-0000-000000000007'),
  ('discord', '100000000000000008', '00000000-0000-0000-0000-000000000008'),
  ('discord', '100000000000000010', '00000000-0000-0000-0000-000000000001'),
  ('google',  '100000000000000011', '00000000-0000-0000-0000-000000000011');
insert into public.xchange_app_links (discord_id, profile_id) values
  ('100000000000000009', '00000000-0000-0000-0000-000000000009'),
  ('100000000000000010', '00000000-0000-0000-0000-000000000010');

-- Genau die öffentlichen Karten, über Website und App, Website vor App
do $$
declare got text;
begin
  set local role anon;
  select string_agg(discord_id || '=' || handle, ',' order by discord_id) into got
    from public.xchange_card_handles('test-schluessel-mit-mindestens-32-zeichen',
      array['100000000000000001','100000000000000002','100000000000000003','100000000000000004','100000000000000005',
            '100000000000000006','100000000000000007','100000000000000008','100000000000000009','100000000000000010',
            '100000000000000011','100000000000000099','kein-snowflake']);
  if got is distinct from '100000000000000001=anna,100000000000000005=emil,100000000000000009=appi,100000000000000010=anna' then
    raise exception 'falsche Handles: %', got;
  end if;
end $$;

-- Falscher, kurzer oder fehlender Schlüssel: 42501
do $$
declare k text;
begin
  set local role anon;
  foreach k in array array['falscher-schluessel-mit-mindestens-32-zeichen', 'kurz', null] loop
    begin
      perform public.xchange_card_handles(k, array['100000000000000001']);
      raise exception 'Schlüssel % angenommen', coalesce(k, 'null');
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

-- Mehr als 500 Kennungen: 22023
do $$
begin
  set local role anon;
  perform public.xchange_card_handles('test-schluessel-mit-mindestens-32-zeichen',
    array(select (100000000000000000 + g)::text from generate_series(1, 501) g));
  raise exception '501 Kennungen angenommen';
exception when invalid_parameter_value then null;
end $$;

\echo 'xchange_card_handles: alles grün'
