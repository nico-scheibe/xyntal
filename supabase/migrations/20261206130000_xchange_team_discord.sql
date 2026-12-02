-- Bewerbungen fürs Xchange-Team nur noch mit Xyntal-Konto, das mit Discord verknüpft ist, und Rückmeldung per
-- Discord-DM durch den Bot. Vertrag mit dem Bot (Repo xyntal-app-windows, discord-bot/): Spalten, Trigger und die
-- beiden Abfragen xchange_team_notices / xchange_team_notice_done unten.
--
-- WAS SICH ÄNDERT:
--   public.xchange_team_applications bekommt:
--     user_id        Konto der Bewerbung (auth.users, beim Löschen des Kontos null)
--     discord_id     Discord-Kennung aus auth.identities (Website) oder xchange_app_links (App), NIE aus einer Eingabe
--     discord_name   Anzeigename aus identity_data (≤ 64 Zeichen), nur zur Anzeige im Admin-Bereich
--     decided_at     per Trigger gesetzt, wenn status auf angenommen/abgelehnt wechselt
--     notified_status, notified_at, notify_result, notify_attempts   Stand der Discord-Benachrichtigung (setzt der Bot)
--   Discord gilt als verknüpft über die Website (auth.identities, provider = 'discord') ODER über die Desktop-App
--   (public.xchange_app_links) – dieselbe Logik wie xchange_plans (20261202140000) und xchange_card_handles
--   (20261204130000): Website vor App; eine App-Kennung, die auf der Website zu einem anderen Konto gehört, zählt
--   nicht. Gemeinsam in public.xchange_discord_of(uuid) (intern, kein EXECUTE für Rollen).
--   public.my_xchange_discord() sagt dem eigenen Konto (auth.uid()), ob Discord verknüpft ist und unter welchem
--   Namen – ohne Discord-Kennung. Nur authenticated. Das Formular auf /xchange nutzt sie.
--   Die Spalte discord (früher Formularfeld) darf jetzt leer sein: Neue Bewerbungen haben stattdessen discord_id.
--   Altbestand ohne discord_id bleibt gültig (eine der beiden Angaben muss da sein).
--
--   public.apply_for_xchange_team(...) bekommt eine neue Fassung (alte Signatur wird gelöscht):
--     • p_user_id (uuid) statt p_email und p_discord. Die Edge Function xchange-team-apply setzt p_user_id aus dem
--       geprüften Access-Token (GET /auth/v1/user), nie aus dem Formular. EXECUTE weiter nur service_role.
--     • Konto fehlt → XCHANGE_TEAM_LOGIN. Gesperrt (profiles.banned/banned_until über ban_active() oder
--       auth.users.banned_until) → XCHANGE_TEAM_INVALID:account. Kein Discord verknüpft → XCHANGE_TEAM_NO_DISCORD.
--       E-Mail nicht bestätigt (oder keine E-Mail am Konto) → XCHANGE_TEAM_EMAIL_UNCONFIRMED. Alle mit errcode 22023,
--       XCHANGE_TEAM_LOGIN mit 42501.
--     • E-Mail kommt aus auth.users, Discord-Kennung und -Name aus xchange_discord_of (Website oder App; bei der
--       App ohne Namen).
--     • Je Konto: gleiche Rolle in 24 h und mehr als 4 in 24 h werden still ignoriert (Sperre je Konto per
--       pg_advisory_xact_lock). Globale Bremse 200/h, Honeypot und alle Feldprüfungen bleiben wie in 20261202130000.
--
--   Bot-Abfragen (Zugriff nur mit Bot-Schlüssel aus public.xchange_bot_keys wie xchange_plans, sonst 42501;
--   EXECUTE für anon und authenticated, damit der Bot mit dem anon-Schlüssel plus Bot-Schlüssel auskommt):
--     xchange_team_notices(p_key)  → offene Benachrichtigungen (angenommen/abgelehnt, mit discord_id, noch nicht
--       für diesen Status zugestellt, Entscheidung jünger als 14 Tage), älteste zuerst, höchstens 50.
--       Angenommene nur, wenn das Konto noch existiert und nicht gesperrt ist (dieselbe Prüfung wie beim Einreichen:
--       auth.users.banned_until und profiles über ban_active) – sonst bekäme ein gesperrtes oder gelöschtes Konto die
--       Team-Rolle. Abgelehnte kommen immer (Nachricht und Entzug einer vom Bot vergebenen Rolle).
--     xchange_team_notice_done(p_key, p_id, p_status, p_result, p_done)  → Ergebnis melden. Wirkt nur, wenn die
--       Zeile noch genau p_status hat (sonst hat ein Admin umentschieden: still nichts tun).
--       p_result ist ein kurzer Code [a-z_]{1,40}: ok, dm_closed (done), not_member, member_failed (Discord konnte das
--       Mitglied nicht laden), role_missing, role_failed, dm_failed (nicht done, wird erneut versucht).
--       Bei Ablehnung schreibt der Bot der Person. Eine Team-Rolle, die er für diese Bewerbung vergeben hat, nimmt er
--       wieder weg; von Hand vergebene Rollen bleiben.
--
-- ACHTUNG: 20261202130000 legt beim erneuten Ausführen die alte Signatur wieder an (mit EXECUTE für anon und
--   authenticated); 20261202150000 schlägt nach dieser Migration fehl (alte Signatur fehlt). Wer 20261202130000 noch
--   einmal ausführt, führt danach 20261202150000 und diese Migration noch einmal aus.
--
-- REIHENFOLGE BEIM EINSPIELEN: siehe README (Migrationstabelle). Kurz: diese Migration, sofort danach die Edge
--   Function xchange-team-apply und die Website. Dazwischen zeigt das Formular „wird gerade eingerichtet“
--   (die alte Edge Function findet die alte Signatur nicht mehr: PGRST202 → 503 not_configured); es geht nichts verloren.
--
-- Läuft als Transaktion und lässt sich wiederholen. Prüfung: tests/xchange_team.sql (ab Abschnitt i).
begin;

-- ---------- Spalten ----------
alter table public.xchange_team_applications
  add column if not exists user_id uuid references auth.users (id) on delete set null,
  add column if not exists discord_id text,
  add column if not exists discord_name text,
  add column if not exists decided_at timestamptz,
  add column if not exists notified_status text,
  add column if not exists notified_at timestamptz,
  add column if not exists notify_result text,
  add column if not exists notify_attempts int not null default 0;

alter table public.xchange_team_applications alter column discord drop not null;

alter table public.xchange_team_applications drop constraint if exists xchange_team_discord_id_format;
alter table public.xchange_team_applications add constraint xchange_team_discord_id_format
  check (discord_id ~ '^[0-9]{17,20}$');
alter table public.xchange_team_applications drop constraint if exists xchange_team_discord_name_len;
alter table public.xchange_team_applications add constraint xchange_team_discord_name_len
  check (char_length(discord_name) <= 64 and discord_name !~ '[[:cntrl:]]');
alter table public.xchange_team_applications drop constraint if exists xchange_team_notified_status;
alter table public.xchange_team_applications add constraint xchange_team_notified_status
  check (notified_status in ('angenommen', 'abgelehnt'));
alter table public.xchange_team_applications drop constraint if exists xchange_team_notify_result;
alter table public.xchange_team_applications add constraint xchange_team_notify_result
  check (notify_result ~ '^[a-z_]{1,40}$');
alter table public.xchange_team_applications drop constraint if exists xchange_team_notify_attempts;
alter table public.xchange_team_applications add constraint xchange_team_notify_attempts
  check (notify_attempts >= 0);
-- Altbestand hat den Discord-Namen aus dem Formular, neue Bewerbungen die Kennung aus dem Konto
alter table public.xchange_team_applications drop constraint if exists xchange_team_discord_any;
alter table public.xchange_team_applications add constraint xchange_team_discord_any
  check (discord is not null or discord_id is not null);

create index if not exists xchange_team_applications_user_idx
  on public.xchange_team_applications (user_id, created_at desc);
-- Für den Bot: nur entschiedene, noch nicht zugestellte Zeilen
create index if not exists xchange_team_applications_notice_idx
  on public.xchange_team_applications (decided_at)
  where status in ('angenommen', 'abgelehnt') and discord_id is not null;

-- Tabellenrechte wie bisher: authenticated liest (nur Admins, Zeilenschutz) und ändert nur status.
-- Die neuen Spalten schreibt nur der Trigger bzw. die Bot-Abfrage (SECURITY DEFINER).
revoke all on public.xchange_team_applications from public, anon, authenticated, service_role;
grant select, delete on public.xchange_team_applications to authenticated;
grant update (status) on public.xchange_team_applications to authenticated;

-- ---------- Trigger: Entscheidung merken ----------
create or replace function public.xchange_team_decided()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('angenommen', 'abgelehnt') then
    new.decided_at := now();
    new.notify_attempts := 0;
  end if;
  return new;
end;
$$;
revoke execute on function public.xchange_team_decided() from public, anon, authenticated, service_role;

drop trigger if exists xchange_team_decided on public.xchange_team_applications;
create trigger xchange_team_decided
  before update of status on public.xchange_team_applications
  for each row execute function public.xchange_team_decided();

-- ---------- Discord eines Kontos (Website vor App) ----------
create or replace function public.xchange_discord_of(p_user_id uuid)
returns table (discord_id text, discord_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ws constant text := E' \t\n\r\x0B\x0C'
    || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\200B\200C\200D\2028\2029\202F\205F\2060\3000\FEFF';
  v_id   text;
  v_data jsonb;
  v_name text;
begin
  if p_user_id is null then return; end if;
  -- 1. Website: Discord-Anmeldung bzw. -Verknüpfung des Kontos
  select i.provider_id::text, i.identity_data into v_id, v_data
    from auth.identities i
   where i.user_id = p_user_id and i.provider = 'discord'
   order by i.created_at desc nulls last
   limit 1;
  if v_id is null then
    -- 2. Desktop-App (vom App-Server gespiegelt). Gehört die Kennung auf der Website einem anderen Konto,
    --    ordnen xchange_plans und xchange_card_handles sie jenem zu – dann zählt sie hier nicht.
    select l.discord_id into v_id
      from public.xchange_app_links l
     where l.profile_id = p_user_id
       and not exists (select 1 from auth.identities i
                        where i.provider = 'discord' and i.provider_id::text = l.discord_id and i.user_id <> p_user_id);
    v_data := null; -- die Tabelle hat keinen Namen
  end if;
  if v_id is null or v_id !~ '^[0-9]{17,20}$' then return; end if;
  -- Anzeigename: global_name (bei Supabase unter custom_claims), sonst Benutzername. Steuerzeichen weg, höchstens 64.
  v_name := btrim(regexp_replace(coalesce(
      nullif(btrim(v_data->>'global_name', v_ws), ''),
      nullif(btrim(v_data->'custom_claims'->>'global_name', v_ws), ''),
      nullif(btrim(v_data->>'full_name', v_ws), ''),
      nullif(btrim(v_data->>'user_name', v_ws), ''),
      nullif(btrim(v_data->>'name', v_ws), ''),
      ''), '[[:cntrl:]]', '', 'g'), v_ws);
  discord_id := v_id;
  discord_name := nullif(left(v_name, 64), '');
  return next;
end;
$$;
revoke execute on function public.xchange_discord_of(uuid) from public, anon, authenticated, service_role;

-- Für das Formular: Ist beim eigenen Konto Discord verknüpft, und unter welchem Namen? (keine Kennung)
drop function if exists public.my_xchange_discord();
create function public.my_xchange_discord()
returns table (linked boolean, discord_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_found boolean := false;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet.' using errcode = '42501';
  end if;
  select true, d.discord_name into v_found, v_name from public.xchange_discord_of(v_uid) d;
  linked := coalesce(v_found, false);
  discord_name := v_name;
  return next;
end;
$$;
revoke execute on function public.my_xchange_discord() from public, anon, service_role;
grant execute on function public.my_xchange_discord() to authenticated;

-- ---------- Bewerbung einreichen (neue Fassung) ----------
drop function if exists public.apply_for_xchange_team(text, text, text, text, text, text, text, text, text, text, boolean, text, text);
drop function if exists public.apply_for_xchange_team(uuid, text, text, text, text, text, text, text, text, boolean, text, text);

create function public.apply_for_xchange_team(
  p_user_id uuid, p_role text, p_name text, p_age_group text, p_hours text,
  p_motivation text, p_role_answer text, p_experience text, p_link text, p_consent boolean,
  p_lang text, p_website text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- Leerraum an den Rändern weg; ausdrücklich aufgezählt (siehe 20261202130000)
  v_ws          constant text := E' \t\n\r\x0B\x0C'
    || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\200B\200C\200D\2028\2029\202F\205F\2060\3000\FEFF';
  v_role        text := coalesce(p_role, '');
  v_name        text := btrim(coalesce(p_name, ''), v_ws);
  v_motivation  text := btrim(coalesce(p_motivation, ''), v_ws);
  v_answer      text := btrim(coalesce(p_role_answer, ''), v_ws);
  v_experience  text := btrim(coalesce(p_experience, ''), v_ws);
  v_link        text := btrim(coalesce(p_link, ''), v_ws);
  v_lang        text := case when p_lang = 'en' then 'en' else 'de' end;
  v_email       text;
  v_confirmed   timestamptz;
  v_auth_ban    timestamptz;
  v_discord_id  text;
  v_discord_nm  text;
begin
  -- Honeypot: Bots füllen das unsichtbare Feld. Still ignorieren.
  if btrim(coalesce(p_website, ''), v_ws) <> '' then return; end if;

  -- Konto: muss existieren, darf nicht gesperrt sein, braucht Discord und eine bestätigte E-Mail
  if p_user_id is null then
    raise exception 'XCHANGE_TEAM_LOGIN' using errcode = '42501';
  end if;
  select lower(u.email), u.email_confirmed_at, u.banned_until
    into v_email, v_confirmed, v_auth_ban
    from auth.users u where u.id = p_user_id;
  if not found then
    raise exception 'XCHANGE_TEAM_LOGIN' using errcode = '42501';
  end if;
  if (v_auth_ban is not null and v_auth_ban > now())
     or exists (select 1 from public.profiles p where p.id = p_user_id and public.ban_active(p.banned, p.banned_until)) then
    raise exception 'XCHANGE_TEAM_INVALID:account' using errcode = '22023';
  end if;
  -- Discord: Website-Verknüpfung, sonst Desktop-App (xchange_discord_of, wie xchange_plans)
  select d.discord_id, d.discord_name into v_discord_id, v_discord_nm from public.xchange_discord_of(p_user_id) d;
  if v_discord_id is null then
    raise exception 'XCHANGE_TEAM_NO_DISCORD' using errcode = '22023';
  end if;
  if v_confirmed is null or v_email is null or char_length(v_email) > 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'XCHANGE_TEAM_EMAIL_UNCONFIRMED' using errcode = '22023';
  end if;

  if v_role not in ('creator', 'mod_de', 'mod_en', 'design') then
    raise exception 'XCHANGE_TEAM_INVALID:role' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'XCHANGE_TEAM_INVALID:name' using errcode = '22023';
  end if;
  if coalesce(p_age_group, '') not in ('16-17', '18-24', '25-34', '35+') then
    raise exception 'XCHANGE_TEAM_INVALID:age_group' using errcode = '22023';
  end if;
  -- Moderation erst ab 18
  if v_role in ('mod_de', 'mod_en') and p_age_group = '16-17' then
    raise exception 'XCHANGE_TEAM_INVALID:age_group' using errcode = '22023';
  end if;
  if coalesce(p_hours, '') not in ('1-2', '3-5', '6+') then
    raise exception 'XCHANGE_TEAM_INVALID:hours' using errcode = '22023';
  end if;
  -- Mindestlänge am bereinigten Text: Leerraum-Folgen zählen als ein Zeichen (wie countText in public/xchange.js)
  if char_length(v_motivation) > 1500 or char_length(regexp_replace(v_motivation, '[' || v_ws || ']+', ' ', 'g')) < 80 then
    raise exception 'XCHANGE_TEAM_INVALID:motivation' using errcode = '22023';
  end if;
  if char_length(v_answer) not between 1 and 1500 then
    raise exception 'XCHANGE_TEAM_INVALID:role_answer' using errcode = '22023';
  end if;
  -- Erfahrungsfeld gibt es nur bei der Moderation; bei anderen Rollen wird es verworfen
  if v_role not in ('mod_de', 'mod_en') then v_experience := ''; end if;
  if char_length(v_experience) > 1000 then
    raise exception 'XCHANGE_TEAM_INVALID:experience' using errcode = '22023';
  end if;
  -- Link: nur http(s). Ohne Schema wird https:// ergänzt; jedes andere Schema fällt durch.
  if v_link <> '' then
    if v_link !~* '^https?://' then
      if v_link ~ '://' or v_link ~* '^(javascript|data|vbscript|file|blob|mailto|tel):' then
        raise exception 'XCHANGE_TEAM_INVALID:link' using errcode = '22023';
      end if;
      v_link := 'https://' || v_link;
    end if;
    if char_length(v_link) > 300 or v_link !~* '^https?://[^[:space:]<>"'']+\.[^[:space:]<>"'']+$'
       or v_link !~* '^https?://[^/\\]' or v_link ~* '^https?://[^/\\?#]*@' or translate(v_link, v_ws, '') <> v_link then
      raise exception 'XCHANGE_TEAM_INVALID:link' using errcode = '22023';
    end if;
  elsif v_role = 'design' then
    raise exception 'XCHANGE_TEAM_INVALID:link' using errcode = '22023';
  end if;
  if p_consent is not true then
    raise exception 'XCHANGE_TEAM_INVALID:consent' using errcode = '22023';
  end if;

  -- Notanker gegen Massen-Einsendungen: harte Obergrenze je Stunde
  if (select count(*) from public.xchange_team_applications where created_at > now() - interval '60 minutes') >= 200 then
    raise exception 'XCHANGE_TEAM_RATE' using errcode = '53400';
  end if;

  -- Je Konto: gleichzeitige Aufrufe nacheinander, dann doppelte und zu viele still ignorieren
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended('xchange_team_user:' || p_user_id::text, 0));
  if exists (select 1 from public.xchange_team_applications
             where user_id = p_user_id and role = v_role and created_at > now() - interval '24 hours')
     or (select count(*) from public.xchange_team_applications
         where user_id = p_user_id and created_at > now() - interval '24 hours') >= 4 then
    return;
  end if;

  insert into public.xchange_team_applications
    (role, name, email, discord, user_id, discord_id, discord_name, age_group, hours, motivation, role_answer, experience, link, lang)
  values
    (v_role, v_name, v_email, null, p_user_id, v_discord_id, v_discord_nm, p_age_group, p_hours, v_motivation, v_answer, v_experience, v_link, v_lang);
end;
$$;
revoke execute on function public.apply_for_xchange_team(uuid, text, text, text, text, text, text, text, text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.apply_for_xchange_team(uuid, text, text, text, text, text, text, text, text, boolean, text, text) to service_role;

-- ---------- Bot: offene Benachrichtigungen ----------
drop function if exists public.xchange_team_notices(text);
create function public.xchange_team_notices(p_key text)
returns table (id bigint, discord_id text, role text, status text, lang text, decided_at timestamptz, attempts int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_key is null or length(p_key) < 32 or not exists (
    select 1 from public.xchange_bot_keys k
     where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  ) then
    raise exception 'Kein Zugriff.' using errcode = '42501';
  end if;
  return query
    select a.id, a.discord_id, a.role, a.status, a.lang, a.decided_at, a.notify_attempts
      from public.xchange_team_applications a
     where a.status in ('angenommen', 'abgelehnt')
       and a.discord_id is not null
       and (a.status = 'abgelehnt' or exists (
             select 1 from auth.users u
              where u.id = a.user_id
                and (u.banned_until is null or u.banned_until <= now())
                and not exists (select 1 from public.profiles p
                                 where p.id = u.id and public.ban_active(p.banned, p.banned_until))))
       and a.status is distinct from a.notified_status
       and a.decided_at > now() - interval '14 days'
     order by a.decided_at, a.id
     limit 50;
end;
$$;
revoke execute on function public.xchange_team_notices(text) from public;
grant execute on function public.xchange_team_notices(text) to anon, authenticated;

-- ---------- Bot: Ergebnis melden ----------
drop function if exists public.xchange_team_notice_done(text, bigint, text, text, boolean);
create function public.xchange_team_notice_done(p_key text, p_id bigint, p_status text, p_result text, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or length(p_key) < 32 or not exists (
    select 1 from public.xchange_bot_keys k
     where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  ) then
    raise exception 'Kein Zugriff.' using errcode = '42501';
  end if;
  if p_id is null or p_done is null or coalesce(p_status, '') not in ('angenommen', 'abgelehnt')
     or coalesce(p_result, '') !~ '^[a-z_]{1,40}$' then
    raise exception 'Ungültige Angaben.' using errcode = '22023';
  end if;
  -- Nur wirksam, wenn die Zeile noch genau diesen Status hat; sonst hat ein Admin umentschieden.
  if p_done then
    update public.xchange_team_applications
       set notified_status = p_status, notified_at = now(), notify_result = p_result
     where id = p_id and status = p_status;
  else
    update public.xchange_team_applications
       set notify_attempts = notify_attempts + 1, notify_result = p_result
     where id = p_id and status = p_status;
  end if;
end;
$$;
revoke execute on function public.xchange_team_notice_done(text, bigint, text, text, boolean) from public;
grant execute on function public.xchange_team_notice_done(text, bigint, text, text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
