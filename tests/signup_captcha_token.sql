-- Turnstile-Token wird nicht gespeichert (Migration 20261130120000_signup_captcha_token.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/signup_captcha_token.sql
\set ON_ERROR_STOP on

-- Rollen wie in Supabase
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

-- Stubs: auth.users und ein AFTER-INSERT-Trigger wie handle_new_user, der festhält, was er sieht
create schema auth;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
  raw_user_meta_data jsonb default '{}'::jsonb);
create table auth.identities(id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade, provider text not null,
  identity_data jsonb not null default '{}'::jsonb);
create table public.seen_meta(id uuid primary key, meta jsonb);
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.seen_meta(id, meta) values (new.id, new.raw_user_meta_data);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bestand: Konto und Identität, die das Token schon tragen (Site Key war vor der Migration live)
insert into auth.users(id, email, raw_user_meta_data)
  values ('00000000-0000-0000-0000-0000000000e0', 'alt@example.com', '{"name":"Alt","turnstile_token":"alt"}');
insert into auth.identities(user_id, provider, identity_data)
  values ('00000000-0000-0000-0000-0000000000e0', 'email', '{"sub":"e0","email":"alt@example.com","turnstile_token":"alt"}');

\i supabase/migrations/20261130120000_signup_captcha_token.sql
-- zweimal ausführbar
\i supabase/migrations/20261130120000_signup_captcha_token.sql

do $$
declare
  a constant uuid := '00000000-0000-0000-0000-00000000000a';
  b constant uuid := '00000000-0000-0000-0000-00000000000b';
  c constant uuid := '00000000-0000-0000-0000-00000000000c';
  d constant uuid := '00000000-0000-0000-0000-00000000000d';
  m jsonb;
begin
  -- Registrierung mit Token: Token weg, alles andere bleibt
  insert into auth.users(id, email, raw_user_meta_data)
    values (a, 'a@example.com', '{"name":"Anna","birthdate":"2000-01-01","turnstile_token":"geheim"}');
  select raw_user_meta_data into m from auth.users where id = a;
  assert m = '{"name":"Anna","birthdate":"2000-01-01"}'::jsonb, 'Token entfernt, Rest bleibt: ' || m;
  -- handle_new_user (AFTER INSERT) sieht das Token schon nicht mehr
  select meta into m from public.seen_meta where id = a;
  assert m = '{"name":"Anna","birthdate":"2000-01-01"}'::jsonb, 'AFTER-Trigger sieht kein Token: ' || m;

  -- ohne Token: unverändert
  insert into auth.users(id, email, raw_user_meta_data) values (b, 'b@example.com', '{"name":"Ben"}');
  assert (select raw_user_meta_data from auth.users where id = b) = '{"name":"Ben"}'::jsonb, 'ohne Token unverändert';

  -- null und Nicht-Objekte brechen die Anlage nicht ab
  insert into auth.users(id, email, raw_user_meta_data) values (c, 'c@example.com', null);
  assert (select raw_user_meta_data from auth.users where id = c) is null, 'null bleibt null';
  insert into auth.users(id, email, raw_user_meta_data) values (d, 'd@example.com', '["turnstile_token"]');
  assert (select raw_user_meta_data from auth.users where id = d) = '["turnstile_token"]'::jsonb, 'Liste bleibt unberührt';

  -- nachträglich gesetzt (zweite Registrierung, auth.updateUser): wieder entfernt
  update auth.users set raw_user_meta_data = '{"name":"Ben","turnstile_token":"nochmal"}' where id = b;
  assert (select raw_user_meta_data from auth.users where id = b) = '{"name":"Ben"}'::jsonb, 'Token auch beim Ändern entfernt';
  -- andere Spalten ändern geht weiter
  update auth.users set email_confirmed_at = now() where id = a;
  assert (select email_confirmed_at from auth.users where id = a) is not null, 'Bestätigung läuft weiter';
end $$;

-- auth.identities.identity_data: GoTrue kopiert die Anmelde-Metadaten auch dorthin
do $$
declare
  a constant uuid := '00000000-0000-0000-0000-00000000000a';
  b constant uuid := '00000000-0000-0000-0000-00000000000b';
  e0 constant uuid := '00000000-0000-0000-0000-0000000000e0';
  m jsonb;
begin
  -- Bestand wurde bereinigt
  assert (select raw_user_meta_data from auth.users where id = e0) = '{"name":"Alt"}'::jsonb, 'Bestand auth.users bereinigt';
  assert (select identity_data from auth.identities where user_id = e0) = '{"sub":"e0","email":"alt@example.com"}'::jsonb, 'Bestand auth.identities bereinigt';

  insert into auth.identities(user_id, provider, identity_data)
    values (a, 'email', '{"sub":"a","email":"a@example.com","name":"Anna","email_verified":false,"turnstile_token":"geheim"}');
  select identity_data into m from auth.identities where user_id = a;
  assert m = '{"sub":"a","email":"a@example.com","name":"Anna","email_verified":false}'::jsonb, 'Identität: Token entfernt, Rest bleibt: ' || m;

  -- ohne Token (z. B. Google): unverändert
  insert into auth.identities(user_id, provider, identity_data) values (b, 'google', '{"sub":"g1","email":"b@example.com"}');
  assert (select identity_data from auth.identities where user_id = b) = '{"sub":"g1","email":"b@example.com"}'::jsonb, 'Identität ohne Token unverändert';

  -- nachträglich gesetzt: wieder entfernt; andere Spalten ändern geht weiter
  update auth.identities set identity_data = identity_data || '{"turnstile_token":"nochmal"}' where user_id = b;
  assert (select identity_data from auth.identities where user_id = b) = '{"sub":"g1","email":"b@example.com"}'::jsonb, 'Identität: Token auch beim Ändern entfernt';
  update auth.identities set provider = 'google' where user_id = b;

  -- nirgends mehr ein Token
  assert not exists (select 1 from auth.users where raw_user_meta_data::text like '%turnstile_token":%'), 'kein Token in auth.users';
  assert not exists (select 1 from auth.identities where identity_data ? 'turnstile_token'), 'kein Token in auth.identities';
end $$;

-- Die Trigger-Funktionen sind nicht von außen aufrufbar
do $$ begin
  assert not has_function_privilege('anon', 'public.strip_signup_captcha_token_identity()', 'execute'), 'anon darf nicht (Identität)';
  assert not has_function_privilege('authenticated', 'public.strip_signup_captcha_token_identity()', 'execute'), 'authenticated darf nicht (Identität)';
  assert not has_function_privilege('anon', 'public.strip_signup_captcha_token()', 'execute'), 'anon darf nicht';
  assert not has_function_privilege('authenticated', 'public.strip_signup_captcha_token()', 'execute'), 'authenticated darf nicht';
end $$;

\echo ok – signup_captcha_token: Token wird vor dem Speichern aus auth.users und auth.identities entfernt
