-- Gemeinsame 2FA für Website und Desktop-App (Migration 20261207120000_app_gemeinsame_2fa.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/app_gemeinsame_2fa.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- auth.mfa_factors wie im Supabase-Auth-Schema (Enums, not null, eindeutiger Name je Konto).
create schema auth;
create table auth.users(id uuid primary key, email text);
create type auth.factor_type as enum ('totp', 'webauthn', 'phone');
create type auth.factor_status as enum ('unverified', 'verified');
create table auth.mfa_factors(
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  friendly_name text,
  factor_type auth.factor_type not null,
  status auth.factor_status not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  secret text,
  phone text,
  last_challenged_at timestamptz unique
);
create unique index mfa_factors_user_friendly_name_unique on auth.mfa_factors (friendly_name, user_id)
  where trim(friendly_name) <> '';
grant usage on schema auth to anon, authenticated, service_role;
-- Nur für die Prüfungen unten (laufen als service_role); die Funktionen selbst brauchen das nicht.
grant select on auth.mfa_factors to service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Wie Supabase: neue Funktionen in public sind standardmäßig für alle Rollen ausführbar.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- Erste Fassung (ohne Parameter, alle Konten) wie aus einem früheren Stand: die Migration muss sie entfernen.
create function public.app_totp_factors() returns table(user_id uuid, secret text) language sql stable as $$
  select f.user_id, f.secret from auth.mfa_factors f $$;

\i supabase/migrations/20261207120000_app_gemeinsame_2fa.sql
\i supabase/migrations/20261207120000_app_gemeinsame_2fa.sql

-- a: hat schon einen bestätigten Faktor (Website) · b: nur einen angefangenen · c: keinen · d: zwei bestätigte
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'Xyntal 2026-11-01', 'totp', 'verified', 'AAAAAAAAAAAAAAAA', now() - interval '1 day', now()),
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'Xyntal', 'totp', 'unverified', 'BBBBBBBBBBBBBBBB', now() - interval '1 day', now()),
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000d', 'Xyntal 2026-10-01', 'totp', 'verified', 'DDDDDDDDDDDDDDD2', now() - interval '2 days', now()),
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000d', 'Xyntal 2026-10-02', 'totp', 'verified', 'DDDDDDDDDDDDDDD3', now() - interval '1 day', now()),
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000d', 'Xyntal 2026-10-03', 'totp', 'unverified', 'DDDDDDDDDDDDDDD4', now(), now());

create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FEHLER: %', msg; end if; end $$;
-- Läuft p_sql als p_role durch? (Fehler werden abgefangen, die Rolle danach zurückgesetzt.)
create function pg_temp.runs_as(p_role text, p_sql text) returns boolean language plpgsql as $$
begin
  execute format('set local role %I', p_role);
  execute p_sql;
  reset role;
  return true;
exception when others then
  reset role;
  return false;
end $$;

create function pg_temp.alle() returns uuid[] language sql as $$
  select array['00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000ff']::uuid[] $$;

-- 1. Rechte: anon und authenticated können nichts davon ausführen, service_role alles.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    perform pg_temp.check(not pg_temp.runs_as(r, $q$select * from public.app_totp_factors(array['00000000-0000-0000-0000-00000000000a']::uuid[])$q$), r || ' darf app_totp_factors');
    perform pg_temp.check(not pg_temp.runs_as(r, $q$select public.app_totp_factor('00000000-0000-0000-0000-00000000000a')$q$), r || ' darf app_totp_factor');
    perform pg_temp.check(not pg_temp.runs_as(r, $q$select public.app_totp_enroll('00000000-0000-0000-0000-00000000000c', 'CCCCCCCCCCCCCCCC')$q$), r || ' darf app_totp_enroll');
    perform pg_temp.check(not pg_temp.runs_as(r, $q$select public.app_totp_remove('00000000-0000-0000-0000-00000000000a')$q$), r || ' darf app_totp_remove');
    perform pg_temp.check(not has_function_privilege(r, 'public.app_totp_factors(uuid[])', 'execute'), r || ' hat execute auf app_totp_factors');
    perform pg_temp.check(not has_function_privilege(r, 'public.app_totp_factor(uuid)', 'execute'), r || ' hat execute auf app_totp_factor');
    perform pg_temp.check(not has_function_privilege(r, 'public.app_totp_enroll(uuid, text)', 'execute'), r || ' hat execute auf app_totp_enroll');
    perform pg_temp.check(not has_function_privilege(r, 'public.app_totp_remove(uuid)', 'execute'), r || ' hat execute auf app_totp_remove');
  end loop;
  perform pg_temp.check(has_function_privilege('service_role', 'public.app_totp_factors(uuid[])', 'execute'), 'service_role fehlt app_totp_factors');
  perform pg_temp.check(has_function_privilege('service_role', 'public.app_totp_factor(uuid)', 'execute'), 'service_role fehlt app_totp_factor');
  perform pg_temp.check(has_function_privilege('service_role', 'public.app_totp_enroll(uuid, text)', 'execute'), 'service_role fehlt app_totp_enroll');
  perform pg_temp.check(has_function_privilege('service_role', 'public.app_totp_remove(uuid)', 'execute'), 'service_role fehlt app_totp_remove');
  -- Nur die Fassung mit Liste, keine parameterlose und keine weiteren Overloads.
  perform pg_temp.check((select count(*) from pg_proc where proname = 'app_totp_factors' and pronamespace = 'public'::regnamespace) = 1, 'app_totp_factors: nicht genau eine Fassung');
  perform pg_temp.check(to_regprocedure('public.app_totp_factors()') is null, 'parameterlose app_totp_factors existiert');
  perform pg_temp.check(not exists (select 1 from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000c'), 'Aufruf ohne Recht hat Faktor angelegt');
end $$;

-- Ab hier als service_role, wie der App-Server über PostgREST.
set role service_role;

-- 2. Lesen: neuester bestätigter TOTP-Faktor, angefangene zählen nicht; unbekannte Konten sind nicht „2FA aus“.
do $$ begin
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000a') = 'AAAAAAAAAAAAAAAA', 'factor a falsch');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000b') is null, 'factor b: unbestätigter Faktor zählt');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000c') is null, 'factor c nicht null');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000d') = 'DDDDDDDDDDDDDDD3', 'factor d nicht der neueste bestätigte');
  begin
    perform public.app_totp_factor('00000000-0000-0000-0000-0000000000ff');
    raise exception 'FEHLER: factor unbekanntes Konto ohne Fehler';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.app_totp_factor(null);
    raise exception 'FEHLER: factor(null) ohne Fehler';
  exception when invalid_parameter_value then null;
  end;
  -- Jedes vorhandene Konto genau eine Zeile (ohne Faktor: secret null), das unbekannte ff fehlt.
  perform pg_temp.check((select count(*) from public.app_totp_factors(pg_temp.alle())) = 4, 'factors: nicht genau a, b, c, d');
  perform pg_temp.check((select count(distinct user_id) from public.app_totp_factors(pg_temp.alle())) = 4, 'factors: Konto doppelt');
  perform pg_temp.check(not exists (select 1 from public.app_totp_factors(pg_temp.alle()) where user_id = '00000000-0000-0000-0000-0000000000ff'), 'factors: unbekanntes Konto geliefert');
  perform pg_temp.check(exists (select 1 from public.app_totp_factors(pg_temp.alle()) where user_id = '00000000-0000-0000-0000-00000000000b' and secret is null), 'factors b: nicht mit secret null');
  perform pg_temp.check(exists (select 1 from public.app_totp_factors(pg_temp.alle()) where user_id = '00000000-0000-0000-0000-00000000000c' and secret is null), 'factors c: nicht mit secret null');
  perform pg_temp.check((select count(*) from public.app_totp_factors(array['00000000-0000-0000-0000-0000000000ff']::uuid[])) = 0, 'factors: nur unbekanntes Konto liefert Zeile');
  perform pg_temp.check(exists (select 1 from public.app_totp_factors(pg_temp.alle()) where user_id = '00000000-0000-0000-0000-00000000000a' and secret = 'AAAAAAAAAAAAAAAA'), 'factors a fehlt');
  perform pg_temp.check(exists (select 1 from public.app_totp_factors(pg_temp.alle()) where user_id = '00000000-0000-0000-0000-00000000000d' and secret = 'DDDDDDDDDDDDDDD3'), 'factors d nicht der neueste');
  -- Nur angefragte Konten.
  perform pg_temp.check((select count(*) from public.app_totp_factors(array['00000000-0000-0000-0000-00000000000a']::uuid[])) = 1, 'factors: Konto a allein nicht 1 Zeile');
  perform pg_temp.check(not exists (select 1 from public.app_totp_factors(array['00000000-0000-0000-0000-00000000000a']::uuid[]) where user_id <> '00000000-0000-0000-0000-00000000000a'), 'factors: fremdes Konto geliefert');
  perform pg_temp.check((select count(*) from public.app_totp_factors(array['00000000-0000-0000-0000-00000000000a', null, '00000000-0000-0000-0000-00000000000a']::uuid[])) = 1, 'factors: doppelt/null nicht 1 Zeile');
  perform pg_temp.check((select count(*) from public.app_totp_factors(null)) = 0, 'factors(null) liefert Zeilen');
  perform pg_temp.check((select count(*) from public.app_totp_factors('{}'::uuid[])) = 0, 'factors(leer) liefert Zeilen');
  -- Genau 1000 gehen, 1001 nicht.
  perform pg_temp.check((select count(*) from public.app_totp_factors(array(select '00000000-0000-0000-0000-00000000000a'::uuid from generate_series(1, 1000)))) = 1, 'factors: 1000 Einträge abgelehnt');
  begin
    perform public.app_totp_factors(array(select '00000000-0000-0000-0000-00000000000a'::uuid from generate_series(1, 1001)));
    raise exception 'FEHLER: 1001 Einträge angenommen';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- 3. Ungültiges Geheimnis oder unbekanntes Konto: Ausnahme, nichts angelegt.
do $$
declare v text;
begin
  foreach v in array array['', 'abcdefghijklmnop', 'AAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAA1', 'AAAAAAAA AAAAAAAA', 'AAAAAAAAAAAAAAAA=A', repeat('A', 129)] loop
    begin
      perform public.app_totp_enroll('00000000-0000-0000-0000-00000000000c', v);
      raise exception 'FEHLER: ungültiges Geheimnis % angenommen', v;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.app_totp_enroll('00000000-0000-0000-0000-00000000000c', null);
    raise exception 'FEHLER: null als Geheimnis angenommen';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.app_totp_enroll('00000000-0000-0000-0000-0000000000ff', 'CCCCCCCCCCCCCCCC');
    raise exception 'FEHLER: unbekanntes Konto angenommen';
  exception when invalid_parameter_value then null;
  end;
  perform pg_temp.check(not exists (select 1 from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000c'), 'ungültiger Aufruf hat Faktor angelegt');
end $$;

-- 4. Anlegen.
do $$
declare f record;
begin
  -- a hat schon einen bestätigten Faktor: nichts ändern.
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000a', 'AAAAAAAAAAAAAAAA') = 'exists_same', 'a gleich: nicht exists_same');
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000a', 'AAAAAAAAAAAAAAAA====') = 'exists_same', 'a gleich mit Auffüllung: nicht exists_same');
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000a', 'ZZZZZZZZZZZZZZZZ') = 'exists_other', 'a anders: nicht exists_other');
  perform pg_temp.check((select count(*) from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000a') = 1, 'a: Faktoren verändert');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000a') = 'AAAAAAAAAAAAAAAA', 'a: Geheimnis verändert');

  -- b hat nur einen angefangenen Faktor (Name 'Xyntal'): wird ersetzt.
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000b', 'BBBBBBBBBBBBBBB2') = 'created', 'b: nicht created');
  perform pg_temp.check((select count(*) from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000b') = 1, 'b: angefangener Faktor nicht gelöscht');
  select * into f from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000b';
  perform pg_temp.check(f.friendly_name = 'Xyntal' and f.factor_type = 'totp' and f.status = 'verified'
    and f.secret = 'BBBBBBBBBBBBBBB2' and f.created_at = now() and f.updated_at = now() and f.id is not null, 'b: Faktor falsch angelegt');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000b') = 'BBBBBBBBBBBBBBB2', 'b: factor liefert neues Geheimnis nicht');
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000b', 'BBBBBBBBBBBBBBB2') = 'exists_same', 'b: zweiter Aufruf nicht exists_same');

  -- c hat keinen Faktor; Geheimnis mit Auffüllung und maximaler Länge.
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000c', repeat('C', 128) || '==') = 'created', 'c: nicht created');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000c') = repeat('C', 128) || '==', 'c: Geheimnis nicht wie übergeben gespeichert');
  perform pg_temp.check((select count(*) from public.app_totp_factors(pg_temp.alle()) where secret is not null) = 4, 'factors: nicht a, b, c und d mit Geheimnis');
end $$;

-- 5. Entfernen: alle TOTP-Faktoren, bestätigt oder nicht; andere Faktorarten bleiben.
reset role;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, phone)
  values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000d', 'Telefon', 'phone', 'verified', now(), now(), '+490000');
set role service_role;
do $$ begin
  perform pg_temp.check(public.app_totp_remove('00000000-0000-0000-0000-00000000000d') = 3, 'd: nicht 3 Faktoren gelöscht');
  perform pg_temp.check((select count(*) from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000d') = 1, 'd: Telefon-Faktor gelöscht');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000d') is null, 'd: nach remove noch Faktor');
  perform pg_temp.check(public.app_totp_remove('00000000-0000-0000-0000-00000000000d') = 0, 'd: zweites remove nicht 0');
  perform pg_temp.check(public.app_totp_remove('00000000-0000-0000-0000-0000000000ff') = 0, 'remove unbekanntes Konto nicht 0');
  perform pg_temp.check(public.app_totp_remove('00000000-0000-0000-0000-00000000000a') = 1, 'a: nicht 1 gelöscht');
  perform pg_temp.check((select count(*) from public.app_totp_factors(pg_temp.alle())) = 4, 'factors nach remove nicht 4 Zeilen');
  perform pg_temp.check((select count(*) from public.app_totp_factors(pg_temp.alle()) where secret is not null) = 2, 'factors nach remove nicht nur b und c mit Geheimnis');
  -- Nach dem Entfernen lässt sich wieder ein Faktor anlegen.
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000a', 'ZZZZZZZZZZZZZZZZ') = 'created', 'a: nach remove nicht created');
end $$;
reset role;

-- 6. Gleichzeitig auf der Website bestätigt: Ein Trigger legt beim Insert der App einen zweiten bestätigten Faktor an
-- (wie ein paralleler Website-Abschluss). Die App nimmt ihren eigenen wieder heraus, der Website-Faktor bleibt.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000e');
create function pg_temp.website_parallel() returns trigger language plpgsql as $$
begin
  if new.friendly_name = 'Xyntal' and new.user_id = '00000000-0000-0000-0000-00000000000e' then
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
      values (gen_random_uuid(), new.user_id, 'Xyntal 2026-12-02', 'totp', 'verified', 'EEEEEEEEEEEEEEE2', now(), now());
  end if;
  return null;
end $$;
create trigger website_parallel after insert on auth.mfa_factors for each row execute function pg_temp.website_parallel();
set role service_role;
do $$ begin
  perform pg_temp.check(public.app_totp_enroll('00000000-0000-0000-0000-00000000000e', 'EEEEEEEEEEEEEEEE') = 'exists_other', 'e: parallel nicht exists_other');
  perform pg_temp.check((select count(*) from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000e') = 1, 'e: nicht genau ein Faktor');
  perform pg_temp.check(not exists (select 1 from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000e' and friendly_name = 'Xyntal'), 'e: eigener Faktor nicht entfernt');
  perform pg_temp.check(public.app_totp_factor('00000000-0000-0000-0000-00000000000e') = 'EEEEEEEEEEEEEEE2', 'e: Website-Faktor nicht übrig');
end $$;
reset role;
drop trigger website_parallel on auth.mfa_factors;

\echo 'app_gemeinsame_2fa: alles grün'
