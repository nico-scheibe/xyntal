-- 2FA: „Dieses Gerät 7 Tage merken“.
--
-- Wer 2FA aktiv hat, bestätigt nach der Anmeldung mit Passwort (oder Google, Apple, Discord) den Code aus der
-- Authenticator-App. Nach dieser Bestätigung kann das Mitglied das Gerät merken lassen: Dann reicht auf diesem Gerät
-- 7 Tage lang die Anmeldung ohne Code. Gilt für alles, was über mfa_ok() geht (Website, Adminbereich, Uploads) und
-- über my_session_trusted() für den App-Server (Bot-Panel, Bezahlung).
--
-- WIE ES GEHT
--   1. trust_this_device() – nur direkt nach der Code-Eingabe: aal2 im Token UND ein TOTP-Eintrag im amr-Claim, der
--      höchstens 10 Minuten alt ist – erzeugt einen zufälligen Schlüssel (32 Byte), gibt ihn einmal zurück und
--      speichert nur dessen SHA-256. Ablauf: 7 Tage ab der Code-Eingabe (Zeitpunkt aus amr), ohne Verlängerung durch
--      Benutzen. Eine Sitzung, deren Code länger zurückliegt, kann kein Gerät merken (sonst ließe sich mit einer alten
--      aal2-Sitzung nach „vergessen“ immer wieder ein neues Gerät anlegen).
--   2. Bei der nächsten Anmeldung (aal1) ruft der Browser use_trusted_device(schlüssel) auf. Passt der Schlüssel zu
--      diesem Konto und ist er nicht abgelaufen, wird DIESE Supabase-Sitzung (session_id aus dem Token) als bestätigt
--      vermerkt, längstens bis zum Ablauf des Geräts. Eine andere Sitzung, ein anderes Konto oder ein fremder
--      Schlüssel bekommt nichts.
--   3. mfa_ok() zählt eine so vermerkte Sitzung wie aal2.
--
-- WAS IMMER DEN ECHTEN CODE BRAUCHT
--   Passwort und E-Mail ändern, 2FA ausschalten: Die Website verlangt dafür den Code (aal2), auch auf einem gemerkten
--   Gerät; Supabase selbst lehnt diese Änderungen bei aktivem Faktor ohne aal2 ab. Ein gemerktes Gerät hebt die
--   Sitzung NICHT auf aal2 an.
--   Konto löschen (delete_my_account): prüft ab hier mfa_code_ok() statt mfa_ok() – der echte Code, kein Gerät.
--   Ein neues Gerät merken (trust_this_device): nur direkt nach dem Code (siehe 1.).
--
-- WANN ALLE GEMERKTEN GERÄTE VERFALLEN (Trigger, unabhängig von der Website)
--   - Passwort geändert, E-Mail geändert oder E-Mail-Änderung angestoßen (auth.users);
--   - ein 2FA-Faktor entfernt oder geändert (auth.mfa_factors), also auch 2FA ausgeschaltet;
--   - das Mitglied klickt „Gemerkte Geräte vergessen“ (forget_trusted_devices).
--
-- Tabellen ohne Rechte für anon/authenticated und ohne Policy: Zugriff nur über die Funktionen.
-- Setzt pgcrypto im Schema extensions voraus (extensions.gen_random_bytes, wie 20261202140000).
-- Darf mehrfach laufen.

begin;

create table if not exists public.trusted_devices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists trusted_devices_user_idx on public.trusted_devices (user_id);
alter table public.trusted_devices enable row level security;
revoke all on public.trusted_devices from public, anon, authenticated;

create table if not exists public.trusted_sessions (
  session_id  uuid primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  device_id   uuid not null references public.trusted_devices (id) on delete cascade,
  expires_at  timestamptz not null
);
create index if not exists trusted_sessions_user_idx on public.trusted_sessions (user_id);
alter table public.trusted_sessions enable row level security;
revoke all on public.trusted_sessions from public, anon, authenticated;

-- Die Supabase-Sitzung des aktuellen Tokens, oder null.
create or replace function public.current_session_id()
returns uuid language plpgsql stable set search_path = '' as $$
declare v text := auth.jwt() ->> 'session_id';
begin
  if v is null or v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  return v::uuid;
end;
$$;
revoke execute on function public.current_session_id() from public, anon, authenticated;

-- Ist die aktuelle Sitzung über ein gemerktes Gerät bestätigt?
create or replace function public.session_trusted()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.trusted_sessions s
     where s.session_id = public.current_session_id()
       and s.user_id = auth.uid()
       and s.expires_at > now());
$$;
revoke execute on function public.session_trusted() from public, anon, authenticated;

-- Der echte Code: aal2 im Token, oder das Konto hat keine 2FA. Genau das bisherige mfa_ok() (017_security.sql).
-- Für Schritte, die ein gemerktes Gerät nicht ersetzt (Konto löschen).
create or replace function public.mfa_code_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is null
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified');
$$;
revoke execute on function public.mfa_code_ok() from public, anon;
grant execute on function public.mfa_code_ok() to authenticated;

-- Wie bisher (017_security.sql), dazu: eine über ein gemerktes Gerät bestätigte Sitzung.
create or replace function public.mfa_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is null
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified')
      or public.session_trusted();
$$;
grant execute on function public.mfa_ok() to anon, authenticated;

-- Für die Website und den App-Server: Gilt die 2FA dieser Sitzung über ein gemerktes Gerät als bestätigt?
create or replace function public.my_session_trusted()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.session_trusted();
$$;
revoke execute on function public.my_session_trusted() from public, anon;
grant execute on function public.my_session_trusted() to authenticated;

-- Dieses Gerät 7 Tage merken. Nur direkt nach echter Code-Bestätigung (aal2) und nur mit verifiziertem Faktor.
-- Gibt den Schlüssel einmal zurück; gespeichert wird nur sein Hash. Höchstens 10 Geräte je Konto (die ältesten gehen).
create or replace function public.trust_this_device()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_token text;
  v_code_at timestamptz;
  v_expires timestamptz;
begin
  if v_uid is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  -- Wann in dieser Sitzung zuletzt ein TOTP-Code eingegeben wurde (amr: [{method, timestamp}, …], Sekunden).
  select max(to_timestamp((e ->> 'timestamp')::double precision)) into v_code_at
    from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) e
   where e ->> 'method' = 'totp' and (e ->> 'timestamp') ~ '^\d{1,12}(\.\d+)?$';
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
     or not exists (select 1 from auth.mfa_factors where user_id = v_uid and status = 'verified')
     or v_code_at is null or v_code_at < now() - interval '10 minutes' or v_code_at > now() + interval '1 minute' then
    raise exception 'Bitte bestätige zuerst deinen 2FA-Code.' using errcode = '42501';
  end if;
  v_expires := v_code_at + interval '7 days';
  delete from public.trusted_devices where user_id = v_uid and expires_at <= now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.trusted_devices (user_id, token_hash, expires_at)
  values (v_uid, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_expires);
  delete from public.trusted_devices
   where id in (select id from public.trusted_devices where user_id = v_uid order by created_at desc offset 10);
  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$$;
revoke execute on function public.trust_this_device() from public, anon;
grant execute on function public.trust_this_device() to authenticated;

-- Gemerktes Gerät für DIESE Sitzung einlösen. true: Die Sitzung gilt bis zum Ablauf des Geräts als 2FA-bestätigt.
-- false: kein passendes, gültiges Gerät dieses Kontos (der Browser vergisst den Schlüssel dann).
create or replace function public.use_trusted_device(p_token text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid := public.current_session_id();
  d public.trusted_devices;
begin
  if v_uid is null or v_sid is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' then return false; end if;
  select * into d from public.trusted_devices
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and user_id = v_uid
     and expires_at > now();
  if d.id is null then return false; end if;
  delete from public.trusted_sessions where user_id = v_uid and expires_at <= now();
  insert into public.trusted_sessions (session_id, user_id, device_id, expires_at)
  values (v_sid, v_uid, d.id, d.expires_at)
  on conflict (session_id) do update set device_id = excluded.device_id, expires_at = excluded.expires_at
   where public.trusted_sessions.user_id = v_uid;
  return public.session_trusted();
end;
$$;
revoke execute on function public.use_trusted_device(text) from public, anon;
grant execute on function public.use_trusted_device(text) to authenticated;

-- Alle gemerkten Geräte dieses Kontos vergessen (auch die Sitzungen, die darüber bestätigt sind).
create or replace function public.forget_trusted_devices()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  -- Nur mit bestätigter 2FA (Code oder gemerktes Gerät): mit dem Passwort allein lässt sich nichts löschen.
  if not public.mfa_ok() then raise exception 'Bitte bestätige zuerst deinen 2FA-Code.' using errcode = '42501'; end if;
  delete from public.trusted_devices where user_id = auth.uid();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.forget_trusted_devices() from public, anon;
grant execute on function public.forget_trusted_devices() to authenticated;

-- Wie viele Geräte dieses Kontos gerade gemerkt sind (für die Sicherheitsseite).
create or replace function public.my_trusted_devices()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.trusted_devices
   where user_id = auth.uid() and expires_at > now() and public.mfa_ok();
$$;
revoke execute on function public.my_trusted_devices() from public, anon;
grant execute on function public.my_trusted_devices() to authenticated;

-- Passwort oder E-Mail geändert (auch eine angestoßene E-Mail-Änderung): alle gemerkten Geräte verfallen.
create or replace function public.forget_devices_on_credentials()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password
     or new.email is distinct from old.email
     or (new.email_change is distinct from old.email_change and coalesce(new.email_change, '') <> '') then
    delete from public.trusted_devices where user_id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public.forget_devices_on_credentials() from public, anon, authenticated;
drop trigger if exists forget_devices_on_credentials on auth.users;
create trigger forget_devices_on_credentials after update of encrypted_password, email, email_change on auth.users
  for each row execute function public.forget_devices_on_credentials();

-- Ein 2FA-Faktor entfernt oder geändert (auch: 2FA ausgeschaltet): alle gemerkten Geräte verfallen.
create or replace function public.forget_devices_on_factor()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Supabase schreibt bei einer Anfrage auch Spalten mit unverändertem Wert: nur echte Änderungen zählen.
  if tg_op = 'DELETE' or new.status is distinct from old.status or new.secret is distinct from old.secret then
    delete from public.trusted_devices where user_id = old.user_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.forget_devices_on_factor() from public, anon, authenticated;
drop trigger if exists forget_devices_on_factor on auth.mfa_factors;
create trigger forget_devices_on_factor after delete or update of status, secret on auth.mfa_factors
  for each row execute function public.forget_devices_on_factor();

-- Konto löschen: wie 20261118180000_altersgrenze_sperrliste.sql, nur mit dem echten Code (mfa_code_ok) statt mfa_ok.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet.';
  end if;
  if not public.mfa_code_ok() then
    raise exception 'Bitte bestätige zuerst deinen 2FA-Code.';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  delete from public.newsletter where email = lower(v_email);
  begin
    perform public.remember_age_block(auth.uid());
  exception when others then
    raise log 'delete_my_account: Altersgrenzen-Sperre nicht gesetzt, Löschen läuft weiter (SQLSTATE %)', sqlstate;
  end;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
commit;
