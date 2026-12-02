-- 2FA „Dieses Gerät 7 Tage merken“ (Migration 20261205120000_geraet_merken.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/geraet_merken.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema auth;
create table auth.users(id uuid primary key, email text, email_change text default '', encrypted_password text);
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text, secret text, last_challenged_at timestamptz);
-- Wie Supabase: Claims aus request.jwt.claims.
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema extensions to anon, authenticated;

\i supabase/migrations/20261205120000_geraet_merken.sql
\i supabase/migrations/20261205120000_geraet_merken.sql

insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.org', 'h1'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.org', 'h1'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.org', 'h1');
-- a und b mit 2FA, c ohne
insert into auth.mfa_factors (user_id, status, secret) values
  ('00000000-0000-0000-0000-00000000000a', 'verified', 's'),
  ('00000000-0000-0000-0000-00000000000b', 'verified', 's');

-- Als Mitglied mit Sitzung und aal anfragen. aal2 heißt: Code gerade eben eingegeben (TOTP-Eintrag im amr, wie GoTrue),
-- außer `p_code_vor` sagt, wie lange der Code zurückliegt.
create function pg_temp.als(p_user text, p_session text, p_aal text, p_code_vor interval default interval '0') returns void language plpgsql as $$
declare amr jsonb := jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', floor(extract(epoch from now() - interval '1 hour'))));
begin
  if p_aal = 'aal2' then
    amr := amr || jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', floor(extract(epoch from now() - p_code_vor))));
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'session_id', p_session, 'aal', p_aal, 'amr', amr, 'role', 'authenticated')::text, false);
  set role authenticated;
end $$;
create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FEHLER: %', msg; end if; end $$;
create table pg_temp.merk (name text primary key, token text);
grant all on pg_temp.merk to authenticated;

-- a, Sitzung 1, nur Passwort (aal1): kein mfa_ok, kein Gerät merken
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'aal1');
do $$ begin
  perform pg_temp.check(not public.mfa_ok(), 'aal1 mit Faktor gilt als bestätigt');
  begin perform public.trust_this_device(); raise exception 'Gerät ohne Code gemerkt';
  exception when insufficient_privilege then null; end;
  perform pg_temp.check(not public.use_trusted_device(repeat('0', 64)), 'erfundener Schlüssel angenommen');
  perform pg_temp.check(not public.use_trusted_device('kein schlüssel'), 'ungültiger Schlüssel angenommen');
  -- Mit dem Passwort allein: keine Geräte zählen oder vergessen
  begin perform public.forget_trusted_devices(); raise exception 'vergessen ohne 2FA';
  exception when insufficient_privilege then null; end;
  perform pg_temp.check(public.my_trusted_devices() = 0, 'zählen ohne 2FA');
end $$;
reset role;

-- a, aal2-Sitzung, deren Code 11 Minuten zurückliegt: kein neues Gerät (sonst ließe sich nach „vergessen“ neu merken)
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'aal2', interval '11 minutes');
do $$ begin
  begin perform public.trust_this_device(); raise exception 'Gerät mit altem Code gemerkt';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- aal2 ohne TOTP im amr (z. B. anderer Faktor oder fehlender Claim): nein
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","session_id":"10000000-0000-0000-0000-000000000001","aal":"aal2"}', false);
set role authenticated;
do $$ begin
  begin perform public.trust_this_device(); raise exception 'Gerät ohne amr gemerkt';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Code vor 5 Minuten: geht, Ablauf 7 Tage ab dem Code (nicht ab jetzt)
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'aal2', interval '5 minutes');
do $$ declare r jsonb; begin
  r := public.trust_this_device();
  perform pg_temp.check((r->>'expires_at')::timestamptz < now() + interval '7 days' - interval '4 minutes', 'Ablauf nicht ab dem Code');
  perform public.forget_trusted_devices();
end $$;
reset role;

-- a, Sitzung 1 nach dem Code (aal2): Gerät merken
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'aal2');
do $$ declare r jsonb; begin
  r := public.trust_this_device();
  perform pg_temp.check(r->>'token' ~ '^[0-9a-f]{64}$', 'Schlüssel hat nicht das Format');
  perform pg_temp.check((r->>'expires_at')::timestamptz between now() + interval '7 days' - interval '1 minute' and now() + interval '7 days', 'Ablauf nicht 7 Tage');
  insert into pg_temp.merk values ('a', r->>'token');
  perform pg_temp.check(public.my_trusted_devices() = 1, 'Anzahl Geräte');
end $$;
reset role;
do $$ begin
  perform pg_temp.check((select count(*) from public.trusted_devices where token_hash = (select token from pg_temp.merk)) = 0, 'Schlüssel im Klartext gespeichert');
end $$;

-- a, neue Sitzung 2, nur Passwort: Gerät einlösen → bestätigt
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000002', 'aal1');
do $$ begin
  perform pg_temp.check(not public.my_session_trusted(), 'Sitzung vor dem Einlösen schon bestätigt');
  perform pg_temp.check(public.use_trusted_device((select token from pg_temp.merk where name = 'a')), 'eigenes Gerät nicht angenommen');
  perform pg_temp.check(public.mfa_ok() and public.my_session_trusted(), 'eingelöste Sitzung nicht bestätigt');
  -- Konto löschen braucht den echten Code
  perform pg_temp.check(not public.mfa_code_ok(), 'gemerkte Sitzung gilt als echter Code');
  begin perform public.delete_my_account(); raise exception 'Konto ohne Code gelöscht';
  exception when raise_exception then
    if sqlerrm not like '%2FA-Code%' then raise; end if;
  end;
  -- Kein Recht auf die Tabellen
  begin perform count(*) from public.trusted_devices; raise exception 'Tabelle trusted_devices lesbar';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.trusted_sessions; raise exception 'Tabelle trusted_sessions lesbar';
  exception when insufficient_privilege then null; end;
  begin perform public.session_trusted(); raise exception 'session_trusted direkt aufrufbar';
  exception when insufficient_privilege then null; end;
  -- Gemerkt ist nicht aal2: ein weiteres Gerät merken braucht den Code
  begin perform public.trust_this_device(); raise exception 'gemerkte Sitzung durfte ein Gerät merken';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- a, Sitzung 3 ohne Einlösen: nicht bestätigt (gilt je Sitzung)
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000003', 'aal1');
do $$ begin perform pg_temp.check(not public.mfa_ok(), 'andere Sitzung mitbestätigt'); end $$;
reset role;

-- b mit dem Schlüssel von a: nichts
select pg_temp.als('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001', 'aal1');
do $$ begin
  perform pg_temp.check(not public.use_trusted_device((select token from pg_temp.merk where name = 'a')), 'fremder Schlüssel angenommen');
  perform pg_temp.check(not public.mfa_ok(), 'b über fremden Schlüssel bestätigt');
end $$;
reset role;

-- c ohne Faktor: auch mit aal2 kein Gerät merken (nichts zu merken)
select pg_temp.als('00000000-0000-0000-0000-00000000000c', '30000000-0000-0000-0000-000000000001', 'aal2');
do $$ begin
  begin perform public.trust_this_device(); raise exception 'Gerät ohne Faktor gemerkt';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Ohne Sitzungskennung im Token: nichts
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","aal":"aal1"}', false);
set role authenticated;
do $$ begin perform pg_temp.check(not public.use_trusted_device((select token from pg_temp.merk where name = 'a')), 'ohne session_id angenommen'); end $$;
reset role;

-- Abgelaufen: Sitzung und neues Einlösen gelten nicht mehr
update public.trusted_devices set expires_at = now() - interval '1 second';
update public.trusted_sessions set expires_at = now() - interval '1 second';
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000002', 'aal1');
do $$ begin
  perform pg_temp.check(not public.mfa_ok(), 'abgelaufene Sitzung bestätigt');
  perform pg_temp.check(not public.use_trusted_device((select token from pg_temp.merk where name = 'a')), 'abgelaufenes Gerät angenommen');
end $$;
reset role;

-- Neues Gerät merken und einlösen; dann verfallen die Geräte bei Passwort, E-Mail, E-Mail-Änderung und Faktor
create function pg_temp.frisch(p_session text) returns void language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000009', 'aal2');
  r := public.trust_this_device();
  perform pg_temp.als('00000000-0000-0000-0000-00000000000a', p_session, 'aal1');
  perform pg_temp.check(public.use_trusted_device(r->>'token'), 'frisches Gerät nicht angenommen');
  perform pg_temp.check(public.mfa_ok(), 'frisch eingelöste Sitzung nicht bestätigt');
  reset role;
end $$;
create function pg_temp.verfallen(p_session text, p_was text) returns void language plpgsql as $$
begin
  perform pg_temp.als('00000000-0000-0000-0000-00000000000a', p_session, 'aal1');
  perform pg_temp.check(not public.mfa_ok() and public.my_trusted_devices() = 0, 'nach ' || p_was || ' noch gemerkt');
  reset role;
end $$;

select pg_temp.frisch('10000000-0000-0000-0000-000000000011');
-- Supabase schreibt Spalten auch mit unverändertem Wert: das lässt die Geräte stehen
update auth.users set encrypted_password = encrypted_password, email = email where id = '00000000-0000-0000-0000-00000000000a';
update auth.mfa_factors set status = status, last_challenged_at = now() where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000011', 'aal1');
do $$ begin perform pg_temp.check(public.mfa_ok(), 'unveränderte Werte haben die Geräte gelöscht'); end $$;
reset role;
update auth.users set encrypted_password = 'h2' where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.verfallen('10000000-0000-0000-0000-000000000011', 'Passwortänderung');

select pg_temp.frisch('10000000-0000-0000-0000-000000000012');
update auth.users set email_change = 'neu@example.org' where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.verfallen('10000000-0000-0000-0000-000000000012', 'angestoßener E-Mail-Änderung');

select pg_temp.frisch('10000000-0000-0000-0000-000000000013');
update auth.users set email = 'neu@example.org', email_change = '' where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.verfallen('10000000-0000-0000-0000-000000000013', 'E-Mail-Änderung');

select pg_temp.frisch('10000000-0000-0000-0000-000000000014');
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000014', 'aal1');
do $$ begin perform pg_temp.check(public.forget_trusted_devices() = 1, 'vergessen zählt nicht'); end $$;
reset role;
select pg_temp.verfallen('10000000-0000-0000-0000-000000000014', '„Geräte vergessen“');

select pg_temp.frisch('10000000-0000-0000-0000-000000000015');
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000a';
-- Ohne Faktor braucht es keine 2FA (mfa_ok ist dann ohnehin wahr): geprüft wird, dass nichts gemerkt bleibt.
do $$ begin
  perform pg_temp.check((select count(*) from public.trusted_devices where user_id = '00000000-0000-0000-0000-00000000000a') = 0, 'nach 2FA aus noch Geräte');
  perform pg_temp.check((select count(*) from public.trusted_sessions where user_id = '00000000-0000-0000-0000-00000000000a') = 0, 'nach 2FA aus noch Sitzungen');
end $$;

-- Höchstens 10 Geräte je Konto
insert into auth.mfa_factors (user_id, status, secret) values ('00000000-0000-0000-0000-00000000000a', 'verified', 's2');
select pg_temp.als('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000020', 'aal2');
do $$ begin
  for i in 1..12 loop perform public.trust_this_device(); end loop;
  perform pg_temp.check(public.my_trusted_devices() = 10, 'mehr als 10 Geräte');
end $$;
reset role;

-- anon: keine der Funktionen außer mfa_ok
select set_config('request.jwt.claims', '{}', false);
set role anon;
do $$ begin
  perform pg_temp.check(public.mfa_ok(), 'mfa_ok ohne Anmeldung');
  begin perform public.use_trusted_device(repeat('0', 64)); raise exception 'anon darf einlösen';
  exception when insufficient_privilege then null; end;
  begin perform public.trust_this_device(); raise exception 'anon darf merken';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo 'geraet_merken: alles grün'
