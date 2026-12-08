-- Geliehene Identität zählt als 2FA-bestätigt (Migration 20270105120000_service_claims_aal2.sql).
-- Aufbau wie tests/app_seite_baukasten.sql, aber mit echtem mfa_ok() und page_guard() mit 2FA-Prüfung.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/service_claims_aal2.sql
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
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '');
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid unique, handle text, name text, role text, level text, skills text[] default '{}',
  hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, is_public boolean default true);
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text, position int, active boolean default true, created_at timestamptz default now());
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
-- 2FA: hier ECHT nachgebildet (Kern aus 20261205120000_geraet_merken.sql, gemerktes Gerät immer aus).
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, status text not null);
create function public.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is null
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified');
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
-- Inhaltsfilter (vereinfacht wie 20261028150000_content_safety.sql)
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
create function public.service_caller_ok() returns boolean language sql stable as $$ select coalesce(auth.role(), '') = 'service_role' $$;
create function public.content_problem(p text) returns text language sql stable as $$ select case when lower(coalesce(p,'')) ~ 'arschloch' then 'beleidigung' end $$;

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
-- Mitglied "plus" hat eine bestätigte 2FA
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-000000000001', 'verified');

\i supabase/migrations/20261226120000_profil_baukasten.sql
\i supabase/migrations/20261230120000_mcp_karte_links.sql
\i supabase/migrations/20261231130000_app_seite_baukasten.sql

-- page_guard() wie in 20261109120000_security_hardening.sql (mit 2FA-Prüfung); die Kette oben bringt die ältere Fassung.
create or replace function public.page_guard()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.mfa_ok() then raise exception 'Bitte bestätige zuerst deinen 2FA-Code.' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = v_uid and public.ban_active(banned, banned_until)) then
    raise exception 'account banned' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;
revoke execute on function public.page_guard() from public, anon, authenticated;

-- Vorher (Fassung ohne aal): Entwurf eines Mitglieds mit 2FA wird abgelehnt – genau der Fehler aus der App.
do $$
declare v_msg text;
  plus uuid := '00000000-0000-0000-0000-000000000001';
  kit jsonb := '{"v":2,"theme":{"preset":"paper"},"sections":[{"id":"hero0001","type":"hero","props":{"title":"Hallo"}}]}';
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  begin
    perform public.service_member_save_page_draft(plus, kit);
  exception when others then v_msg := sqlerrm;
  end;
  if coalesce(v_msg, '') not like '%2FA%' then raise exception 'ohne aal: 2FA-Ablehnung erwartet, bekam %', v_msg; end if;
end $$;

-- Die neue Fassung (zweimal: darf mehrfach laufen)
\i supabase/migrations/20270105120000_service_claims_aal2.sql
\i supabase/migrations/20270105120000_service_claims_aal2.sql

do $$
declare v jsonb; v_ok boolean; v_failed boolean; v_before text;
  plus uuid := '00000000-0000-0000-0000-000000000001'; frei uuid := '00000000-0000-0000-0000-000000000002';
  kit jsonb := '{"v":2,"theme":{"preset":"paper"},"sections":[{"id":"hero0001","type":"hero","props":{"title":"Hallo"}}]}';
begin
  -- Weiterhin nur mit dem Service-Role-Schlüssel
  begin
    perform public.service_member_save_page_draft(plus, kit);
    v_failed := false;
  exception when others then v_failed := sqlstate = '42501' and sqlerrm = 'service role only';
  end;
  if not v_failed then raise exception 'ohne service_role abgelehnt erwartet'; end if;

  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  v_before := current_setting('request.jwt.claims', true);

  -- Mitglied mit 2FA: Entwurf und Veröffentlichen gehen jetzt durch
  v_ok := public.service_member_save_page_draft(plus, kit);
  if not v_ok then raise exception 'Entwurf mit 2FA'; end if;
  if (select page_draft from public.waitlist_cards where user_id = plus) <> kit then raise exception 'Entwurf mit 2FA nicht gespeichert'; end if;
  v := public.service_member_save_page(plus, kit);
  if (select page->>'v' from public.waitlist_cards where user_id = plus) <> '2' then raise exception 'Seite mit 2FA nicht gespeichert'; end if;
  -- Mitglied ohne 2FA: unverändert
  v_ok := public.service_member_save_page_draft(frei, kit);
  if not v_ok then raise exception 'Entwurf ohne 2FA'; end if;

  -- Identität des Aufrufers ist danach wiederhergestellt (ohne aal)
  if current_setting('request.jwt.claims', true) <> v_before
     or current_setting('request.jwt.claim.role', true) <> 'service_role'
     or coalesce(current_setting('request.jwt.claim.sub', true), '') <> '' then
    raise exception 'Identität nicht wiederhergestellt: %', current_setting('request.jwt.claims', true);
  end if;
end $$;

-- Rechte: as_member_claims für niemanden aufrufbar
do $$ begin
  if has_function_privilege('authenticated', 'public.as_member_claims(uuid,text)', 'execute')
     or has_function_privilege('anon', 'public.as_member_claims(uuid,text)', 'execute')
     or has_function_privilege('service_role', 'public.as_member_claims(uuid,text)', 'execute') then
    raise exception 'Rechte as_member_claims falsch';
  end if;
end $$;

select 'service_claims_aal2: alle Tests bestanden' as ergebnis;
