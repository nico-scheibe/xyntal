-- Geburtsdatum aus der App (Migration 20261209150000_geburtsdatum_aus_app.sql).
-- Geprüft wird: service_set_birthdates() trägt ein Datum nur ein, wenn die Website noch keins hat (nie überschreiben),
-- macht dieselben Folgeschritte wie set_my_birthdate() (ab 16 → aktives Mitglied, unter 16 → gesperrt, Karte offline,
-- abgelehnt bleibt abgelehnt), lehnt ungültige Einträge ab, isoliert einen scheiternden Eintrag ('error'), meldet
-- Abweichungen über die 16-Grenze nur als Ja/Nein und ist nur für service_role aufrufbar (Rechte UND JWT-Rolle).
-- Dazu app_bridge_confirmed_email(): nur bestätigte Adressen, nur service_role. Die Migration läuft zweimal.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/geburtsdatum_aus_app.sql
\set ON_ERROR_STOP on
set datestyle = 'ISO, YMD';

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- ---------- Stubs: nur, was die Migration und ihre Grundlagen anfassen ----------
create schema auth;
create table auth.users (
  id uuid primary key, email text, phone text,
  email_confirmed_at timestamptz, phone_confirmed_at timestamptz, created_at timestamptz not null default now()
);
create table auth.identities (user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null, provider_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- wie Supabase (auth-Schema): alte Einzel-Einstellung, sonst das Feld role aus request.jwt.claims
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'))
$$;
grant usage on schema auth, public to anon, authenticated, service_role;

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  name          text not null default '',
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  banned        boolean not null default false,
  banned_until  timestamptz,
  is_public     boolean not null default true,
  created_at    timestamptz not null default now()
);
create table public.member_birthdates (
  id uuid primary key references public.profiles (id) on delete cascade,
  birthdate date not null, set_at timestamptz not null default now()
);
revoke all on public.member_birthdates from anon, authenticated;
create table public.waitlist_cards (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  handle text, is_public boolean not null default false
);
-- Protokoll der sync_author_age_ok-Aufrufe (statt der acht Inhaltstabellen)
create table public.test_age_sync (id uuid, ok boolean);

-- wie in 20261103180000_website_ban.sql
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;
create function public.age_check_start() returns timestamptz language sql immutable as $$ select timestamptz '2026-11-13 00:00:00+00' $$;
-- wie in 20261113120000_signup_birthdate.sql
create function public.birthdate_from_text(t text)
returns date language plpgsql immutable set search_path = '' as $$
declare
  d date;
begin
  if t is null or t !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  d := t::date;
  if d < date '1900-01-01' then return null; end if;
  return d;
exception when others then
  return null;
end;
$$;
revoke execute on function public.birthdate_from_text(text) from public, anon, authenticated;
-- wie in 20261117120000_age_ok_known_birthdate.sql
create function public.age_ok(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_id is not null and case
    when exists (select 1 from public.member_birthdates b where b.id = p_id)
      then exists (select 1 from public.member_birthdates b where b.id = p_id
                    and b.birthdate <= (current_date - interval '16 years')::date)
    else exists (select 1 from public.profiles p
                  where p.id = p_id and p.created_at < public.age_check_start())
  end;
$$;
revoke execute on function public.age_ok(uuid) from public, anon, authenticated;
-- Stub für 20261118240000: hält nur fest, dass und mit welchem Ergebnis nachgezogen wurde.
-- Für Konto 06 scheitert es absichtlich (Test für 'error').
create function public.sync_author_age_ok(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_id = '00000000-0000-0000-0000-000000000006' then raise exception 'kaputt'; end if;
  insert into public.test_age_sync values (p_id, public.age_ok(p_id));
end;
$$;
revoke execute on function public.sync_author_age_ok(uuid) from public, anon, authenticated, service_role;
-- wie in 20261127170000_ohne_freischaltung_alle_karten.sql
create function public.profile_review_problem(p public.profiles)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = p.id
                  and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null))
     and not exists (select 1 from auth.identities i where i.user_id = p.id and i.provider not in ('email', 'phone')) then
    return 'email';
  end if;
  if public.ban_active(p.banned, p.banned_until) then return 'banned'; end if;
  if not public.age_ok(p.id) then return 'birthdate'; end if;
  return null;
end;
$$;
create function public.auto_approve_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and public.profile_review_problem(new) is null then
    new.status := 'approved';
  end if;
  return new;
end;
$$;
create trigger auto_approve_profile before insert or update on public.profiles
  for each row execute function public.auto_approve_profile();
-- wie in 20261208120000_ohne_freischaltung.sql
create schema private;
create function private.member_active(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_id is not null and exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
     where p.id = p_id
       and p.status <> 'rejected'
       and not public.ban_active(p.banned, p.banned_until)
       and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null
            or exists (select 1 from auth.identities i
                        where i.user_id = p.id and i.provider not in ('email', 'phone')))
       and public.age_ok(p.id)
  );
$$;

-- ---------- Konten (alle neu, also ohne Bestandsschutz, alle bestätigt) ----------
-- 01 neu        kein Datum auf der Website, App sagt 2000-01-01                 → set, danach aktiv + approved
-- 02 vorhanden  Website-Datum 1990-05-05, App sagt 2000-01-01                   → exists, Datum bleibt 1990-05-05
-- 03 jung       kein Datum, App sagt unter 16, Profil approved, Karte öffentlich → set, gesperrt, Karte offline
-- 04 abgelehnt  kein Datum, rejected, App sagt 2000-01-01                      → set, bleibt rejected und nicht aktiv
-- 05 Website-Datum unter 16, App sagt 2000-01-01                               → exists (Abweichung über 16), bleibt gesperrt
-- 06 kaputt     kein Datum, Folgeschritt scheitert                               → error, nichts eingetragen, Rest läuft
-- 07 unbestätigt  Adresse nicht bestätigt                                        → keine Adresse für die App-Brücke
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'neu@example.com',       now()),
  ('00000000-0000-0000-0000-000000000002', 'vorhanden@example.com', now()),
  ('00000000-0000-0000-0000-000000000003', 'jung@example.com',      now()),
  ('00000000-0000-0000-0000-000000000004', 'abgelehnt@example.com', now()),
  ('00000000-0000-0000-0000-000000000005', 'website-jung@example.com', now()),
  ('00000000-0000-0000-0000-000000000006', 'Kaputt@Example.com ', now()),
  ('00000000-0000-0000-0000-000000000007', 'offen@example.com', null);
set session_replication_role = replica;
insert into public.profiles (id, name, status) values
  ('00000000-0000-0000-0000-000000000001', 'Neu',       'pending'),
  ('00000000-0000-0000-0000-000000000002', 'Vorhanden', 'approved'),
  ('00000000-0000-0000-0000-000000000003', 'Jung',      'approved'),
  ('00000000-0000-0000-0000-000000000004', 'Abgelehnt', 'rejected'),
  ('00000000-0000-0000-0000-000000000005', 'WebJung',   'pending'),
  ('00000000-0000-0000-0000-000000000006', 'Kaputt',    'pending'),
  ('00000000-0000-0000-0000-000000000007', 'Offen',     'pending');
insert into public.member_birthdates (id, birthdate) values
  ('00000000-0000-0000-0000-000000000002', '1990-05-05'),
  ('00000000-0000-0000-0000-000000000005', (current_date - interval '14 years')::date);
insert into public.waitlist_cards (user_id, handle, is_public) values ('00000000-0000-0000-0000-000000000003', 'jung', true);
set session_replication_role = origin;

-- ---------- Prüfhilfen ----------
create function public.test_check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FEHLER: %', msg; end if;
end $$;
grant execute on function public.test_check(boolean, text) to anon, authenticated, service_role;
create function public.test_claims(p_role text) returns void language sql as $$
  select set_config('request.jwt.claims', coalesce(jsonb_build_object('role', p_role)::text, ''), false) $$;
grant execute on function public.test_claims(text) to anon, authenticated, service_role;

-- Vorher: 01 ist bestätigt, aber ohne Datum kein aktives Mitglied.
select public.test_check(not private.member_active('00000000-0000-0000-0000-000000000001'), 'vorher: 01 ohne Datum nicht aktiv');

-- ---------- Migration, zweimal ----------
\i supabase/migrations/20261209150000_geburtsdatum_aus_app.sql
\i supabase/migrations/20261209150000_geburtsdatum_aus_app.sql

-- a) Rechte: anon und authenticated dürfen nicht, service_role darf; nicht für PUBLIC
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    begin
      perform public.service_set_birthdates('[{"id": "00000000-0000-0000-0000-000000000001", "birthdate": "2000-01-01"}]');
      raise exception 'FEHLER: a: service_set_birthdates für % aufrufbar', r;
    exception when insufficient_privilege then null;
    end;
    reset role;
  end loop;
end $$;
select public.test_check(not exists (select 1 from public.member_birthdates where id = '00000000-0000-0000-0000-000000000001'),
  'a: abgelehnte Aufrufe haben nichts eingetragen');
select public.test_check(not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.service_set_birthdates(jsonb)'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'),
  'a: nicht für PUBLIC');
select public.test_check(has_function_privilege('service_role', 'public.service_set_birthdates(jsonb)', 'execute'), 'a: service_role darf');
select public.test_check(not has_function_privilege('anon', 'public.service_set_birthdates(jsonb)', 'execute')
                         and not has_function_privilege('authenticated', 'public.service_set_birthdates(jsonb)', 'execute'),
  'a: anon/authenticated ohne EXECUTE');
-- JWT-Rolle: Auch wer EXECUTE hat (Datenbankrolle service_role), aber mit einem anderen Schlüssel kommt, darf nicht.
set role service_role;
do $$
declare r text;
begin
  foreach r in array array['authenticated', 'anon'] loop
    perform public.test_claims(r);
    begin
      perform public.service_set_birthdates('[{"id": "00000000-0000-0000-0000-000000000001", "birthdate": "2000-01-01"}]');
      raise exception 'FEHLER: a: JWT-Rolle % durchgelassen', r;
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.app_bridge_confirmed_email('00000000-0000-0000-0000-000000000001');
      raise exception 'FEHLER: a: app_bridge_confirmed_email mit JWT-Rolle % durchgelassen', r;
    exception when insufficient_privilege then null;
    end;
  end loop;
  -- alte Einzel-Einstellung (request.jwt.claim.role) zählt genauso
  perform public.test_claims(null);
  perform set_config('request.jwt.claim.role', 'authenticated', false);
  begin
    perform public.service_set_birthdates('[]');
    raise exception 'FEHLER: a: request.jwt.claim.role authenticated durchgelassen';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.role', '', false);
end $$;
reset role;
select public.test_check(not exists (select 1 from public.member_birthdates where id = '00000000-0000-0000-0000-000000000001'),
  'a: abgelehnte JWT-Rollen haben nichts eingetragen');
-- Superuser ohne JWT (psql, Wartung) darf; als Beleg ein leerer Aufruf.
select public.test_check((select count(*) from public.service_set_birthdates('[]')) = 0, 'a: Superuser ohne JWT darf');
select public.test_check(not has_function_privilege('anon', 'public.app_bridge_confirmed_email(uuid)', 'execute')
                         and not has_function_privilege('authenticated', 'public.app_bridge_confirmed_email(uuid)', 'execute')
                         and has_function_privilege('service_role', 'public.app_bridge_confirmed_email(uuid)', 'execute'),
  'a: app_bridge_confirmed_email nur service_role');
select public.test_check((select p.prosecdef and p.proconfig @> array['search_path=""']
                            from pg_proc p where p.oid = 'public.service_set_birthdates(jsonb)'::regprocedure),
  'a: security definer mit leerem search_path');

-- b) Der Abgleich, als service_role mit Dienstschlüssel-JWT (wie über PostgREST)
set role service_role;
select public.test_claims('service_role');
create temp table ergebnis as
  select * from public.service_set_birthdates(jsonb_build_array(
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000001', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000002', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000003', 'birthdate', to_char(current_date - interval '15 years', 'YYYY-MM-DD')),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000004', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000005', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000006', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000007', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-0000000000ff', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', 'kein-uuid', 'birthdate', '2000-01-01'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000001', 'birthdate', '1899-12-31'),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000001', 'birthdate', to_char(current_date + 1, 'YYYY-MM-DD')),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000001', 'birthdate', '2001-02-30')));
reset role;
select public.test_check((select array_agg(coalesce(profile_id::text, '-') || ':' || outcome || ':' || age_mismatch) from ergebnis) = array[
    '00000000-0000-0000-0000-000000000001:set:false',
    '00000000-0000-0000-0000-000000000002:exists:false',
    '00000000-0000-0000-0000-000000000003:set:false',
    '00000000-0000-0000-0000-000000000004:set:false',
    '00000000-0000-0000-0000-000000000005:exists:true',
    '00000000-0000-0000-0000-000000000006:error:false',
    '00000000-0000-0000-0000-000000000007:set:false',
    '00000000-0000-0000-0000-0000000000ff:unknown:false',
    '-:invalid:false',
    '00000000-0000-0000-0000-000000000001:invalid:false',
    '00000000-0000-0000-0000-000000000001:invalid:false',
    '00000000-0000-0000-0000-000000000001:invalid:false'],
  'b: Ergebnis je Eintrag');

-- c) 01: Datum eingetragen, Automatik hat freigeschaltet, aktives Mitglied, author_age_ok nachgezogen
select public.test_check((select birthdate from public.member_birthdates where id = '00000000-0000-0000-0000-000000000001') = '2000-01-01', 'c: 01 Datum eingetragen');
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000001') = 'approved', 'c: 01 approved');
select public.test_check(private.member_active('00000000-0000-0000-0000-000000000001'), 'c: 01 aktives Mitglied');
select public.test_check(exists (select 1 from public.test_age_sync where id = '00000000-0000-0000-0000-000000000001' and ok), 'c: 01 author_age_ok nachgezogen');

-- d) 02 und 05: vorhandene Website-Daten bleiben unverändert
select public.test_check((select birthdate from public.member_birthdates where id = '00000000-0000-0000-0000-000000000002') = '1990-05-05', 'd: 02 nicht überschrieben');
select public.test_check((select birthdate from public.member_birthdates where id = '00000000-0000-0000-0000-000000000005') = (current_date - interval '14 years')::date, 'd: 05 nicht überschrieben');
select public.test_check(not private.member_active('00000000-0000-0000-0000-000000000005'), 'd: 05 bleibt gesperrt');
select public.test_check(not exists (select 1 from public.test_age_sync where id in ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005')),
  'd: bei exists keine Folgeschritte');

-- e) 03: unter 16 → eingetragen, nicht aktiv, Profil pending + nicht öffentlich, Karte offline
select public.test_check(exists (select 1 from public.member_birthdates where id = '00000000-0000-0000-0000-000000000003'), 'e: 03 Datum eingetragen');
select public.test_check(not private.member_active('00000000-0000-0000-0000-000000000003'), 'e: 03 nicht aktiv');
select public.test_check((select status = 'pending' and not is_public from public.profiles where id = '00000000-0000-0000-0000-000000000003'), 'e: 03 pending, nicht öffentlich');
select public.test_check(not (select is_public from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000003'), 'e: 03 Karte offline');
select public.test_check(exists (select 1 from public.test_age_sync where id = '00000000-0000-0000-0000-000000000003' and not ok), 'e: 03 author_age_ok auf false');

-- f) 04: abgelehnt bleibt abgelehnt
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000004') = 'rejected', 'f: 04 bleibt rejected');
select public.test_check(not private.member_active('00000000-0000-0000-0000-000000000004'), 'f: 04 nicht aktiv');

-- f2) 06: der gescheiterte Eintrag ist vollständig zurückgenommen
select public.test_check(not exists (select 1 from public.member_birthdates where id = '00000000-0000-0000-0000-000000000006'), 'f2: 06 nichts eingetragen');
select public.test_check(not exists (select 1 from public.test_age_sync where id = '00000000-0000-0000-0000-000000000006'), 'f2: 06 keine Folgeschritte');

-- f3) Bestätigte Adresse für die App-Brücke
set role service_role;
select public.test_claims('service_role');
select public.test_check(public.app_bridge_confirmed_email('00000000-0000-0000-0000-000000000006') = 'kaputt@example.com', 'f3: bestätigt, klein und ohne Leerzeichen');
select public.test_check(public.app_bridge_confirmed_email('00000000-0000-0000-0000-000000000007') is null, 'f3: unbestätigt = null');
select public.test_check(public.app_bridge_confirmed_email('00000000-0000-0000-0000-0000000000ff') is null, 'f3: unbekannt = null');
reset role;

-- g) Zweiter Abgleich: nichts ändert sich, alles exists
set role service_role;
select public.test_claims('service_role');
select public.test_check((select bool_and(outcome = 'exists') from public.service_set_birthdates(
  '[{"id": "00000000-0000-0000-0000-000000000001", "birthdate": "1980-01-01"},
    {"id": "00000000-0000-0000-0000-000000000003", "birthdate": "1980-01-01"}]')), 'g: zweiter Lauf exists');
reset role;
select public.test_check((select birthdate from public.member_birthdates where id = '00000000-0000-0000-0000-000000000001') = '2000-01-01', 'g: 01 unverändert');
select public.test_check(not private.member_active('00000000-0000-0000-0000-000000000003'), 'g: 03 bleibt gesperrt (App kann nicht nachbessern)');

-- h) Eingabe: kein Array, zu viele Einträge
set role service_role;
select public.test_claims('service_role');
do $$ begin
  begin
    perform public.service_set_birthdates('{"id": "x"}');
    raise exception 'FEHLER: h: Objekt statt Array angenommen';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.service_set_birthdates((select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'birthdate', '2000-01-01'))
                                             from generate_series(1, 501)));
    raise exception 'FEHLER: h: 501 Einträge angenommen';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

select 'geburtsdatum_aus_app ok' as ergebnis;
