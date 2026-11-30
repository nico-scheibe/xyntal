-- Bot-Schutz der Konto-Anlage: Das Turnstile-Token nicht speichern.
--
-- Die Website schickt das Token bei der Registrierung als Anmelde-Metadatum mit
-- (signUp({ options: { data: { turnstile_token } } })). Der Auth-Hook „before user created“
-- (supabase/functions/check-signup-captcha) prüft es, BEVOR das Konto in Postgres entsteht.
-- Danach hat das Token keinen Zweck mehr. GoTrue schreibt options.data aber an ZWEI Stellen:
--   1. auth.users.raw_user_meta_data   – käme als user_metadata in jedes Access-Token.
--   2. auth.identities.identity_data   – GoTrue kopiert die Anmelde-Metadaten in die Identität
--                                        der E-Mail-Anmeldung (v2.197, signup.go).
-- Diese Datei entfernt den Schlüssel an beiden Stellen, bevor die Zeile gespeichert wird.
--
-- Beide Trigger laufen BEFORE und ändern nur die neue Zeile selbst. Der Trigger auf auth.users
-- greift damit vor on_auth_user_created (handle_new_user, AFTER INSERT) und unabhängig davon;
-- handle_new_user liest nur benannte Felder (name, headline, …, birthdate) und kopiert den
-- Schlüssel ohnehin nicht. Beide gelten auch für UPDATE, falls GoTrue die Metadaten eines noch
-- unbestätigten Kontos bei einer zweiten Registrierung überschreibt oder jemand den Schlüssel per
-- auth.updateUser() setzt.
--
-- Die Website schickt das Token mit, sobald in public/config.js ein turnstileSiteKey steht –
-- auch wenn der Hook auf dem Server noch aus ist. Diese Datei gehört deshalb vor oder mit dem
-- Site Key eingespielt. Wiederholbar. Keine Abhängigkeit von anderen Migrationen.

-- ---------- 1) auth.users.raw_user_meta_data ----------
create or replace function public.strip_signup_captcha_token()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Nur Objekte anfassen; null und alles andere bleibt, wie es ist.
  if new.raw_user_meta_data is not null
     and pg_catalog.jsonb_typeof(new.raw_user_meta_data) = 'object'
     and new.raw_user_meta_data ? 'turnstile_token' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'turnstile_token';
  end if;
  return new;
end;
$$;
-- Nur als Trigger gedacht, nicht als aufrufbare Funktion.
revoke execute on function public.strip_signup_captcha_token() from public, anon, authenticated;

drop trigger if exists strip_signup_captcha_token on auth.users;
create trigger strip_signup_captcha_token
  before insert or update of raw_user_meta_data on auth.users
  for each row execute function public.strip_signup_captcha_token();

-- ---------- 2) auth.identities.identity_data ----------
create or replace function public.strip_signup_captcha_token_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.identity_data is not null
     and pg_catalog.jsonb_typeof(new.identity_data) = 'object'
     and new.identity_data ? 'turnstile_token' then
    new.identity_data := new.identity_data - 'turnstile_token';
  end if;
  return new;
end;
$$;
revoke execute on function public.strip_signup_captcha_token_identity() from public, anon, authenticated;

drop trigger if exists strip_signup_captcha_token on auth.identities;
create trigger strip_signup_captcha_token
  before insert or update of identity_data on auth.identities
  for each row execute function public.strip_signup_captcha_token_identity();

-- ---------- 3) Bestand ----------
-- Falls der Site Key schon live war, bevor diese Datei lief: liegen gebliebene Token entfernen.
-- Mit Auffangnetz: Fehlt der ausführenden Rolle das Schreibrecht auf die auth-Tabellen, bleiben die
-- Trigger oben trotzdem bestehen; die Meldung sagt dann, dass der Bestand von Hand zu bereinigen ist.
do $$
begin
  update auth.users set raw_user_meta_data = raw_user_meta_data - 'turnstile_token'
    where pg_catalog.jsonb_typeof(raw_user_meta_data) = 'object' and raw_user_meta_data ? 'turnstile_token';
  update auth.identities set identity_data = identity_data - 'turnstile_token'
    where pg_catalog.jsonb_typeof(identity_data) = 'object' and identity_data ? 'turnstile_token';
exception when insufficient_privilege then
  raise warning 'signup_captcha_token: Bestand nicht bereinigt (kein Schreibrecht auf auth.users/auth.identities). Bitte als Eigentuemer der Tabellen nachholen.';
end $$;
