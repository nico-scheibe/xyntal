-- Bewerbungen fürs Xchange-Team (/xchange#bewerbung): Content Creator, Moderation Deutsch/Englisch, Design.
-- Muster wie supabase/010_beta_applications.sql: Einreichen ohne Konto nur über eine Funktion, lesen und
-- bewerten nur Admins. Einmal im Supabase SQL Editor ausführen. Läuft als Transaktion und lässt sich
-- wiederholen (create table if not exists, create or replace, drop policy if exists).
-- Bis dahin zeigt das Formular beim Absenden einen Hinweis, statt die Bewerbung zu speichern.
--
-- WAS DIESE MIGRATION ANLEGT:
--   public.xchange_team_applications – eine Zeile je Bewerbung. Alle Felder mit CHECK auf Werte und Längen.
--     Moderation (mod_de, mod_en) erst ab 18: Altersgruppe 16-17 lehnen Funktion und Tabelle ab.
--   public.apply_for_xchange_team(...) – der EINZIGE Weg, eine Zeile anzulegen. SECURITY DEFINER,
--     search_path = '', prüft jedes Feld selbst und meldet Fehler als 'XCHANGE_TEAM_INVALID:<feld>'
--     (damit das Formular das Feld markieren kann), bremst die Menge und normalisiert den Link.
--
-- RECHTE:
--   Kein INSERT für anon/authenticated (fehlendes Tabellenrecht UND keine Regel). anon hat gar kein Recht.
--   authenticated: SELECT, DELETE und UPDATE nur auf die Spalte status, jeweils nur mit public.is_admin()
--     (Zeilenschutz). Den Text einer Bewerbung kann also auch ein Admin über die Schnittstelle nicht ändern.
--   service_role: kein Recht (der Dienstschlüssel wird hier nicht gebraucht).
--
-- MENGENBREMSE:
--   Global: harte Obergrenze von 200 Bewerbungen in 60 Minuten, danach lehnt die Funktion mit
--     'XCHANGE_TEAM_RATE' ab, bis die Stunde abläuft. Das ist nur ein Notanker gegen das Volllaufen der Tabelle:
--     Wer die Grenze absichtlich füllt, sperrt für diese Zeit auch echte Bewerber aus. Eine Stufe nach
--     E-Mail-Domain gibt es bewusst NICHT (sie ließe sich gezielt gegen Freemail-Nutzer wie gmail.com oder web.de
--     einsetzen). Eine echte Begrenzung pro IP-Adresse bzw. über Turnstile folgt separat.
--   Pro E-Mail-Adresse: höchstens 1 Bewerbung je Adresse und Rolle in 24 Stunden und höchstens 4 je Adresse
--     in 24 Stunden. Was darüber liegt, wird STILLSCHWEIGEND ignoriert (kein Fehler, keine Zeile) – so kann
--     niemand über das Formular prüfen, wer sich schon beworben hat. Eine Sperre je Adresse
--     (pg_advisory_xact_lock) verhindert, dass zwei gleichzeitige Aufrufe beide durchkommen.
--   Honeypot: Ist p_website gefüllt (das Feld sieht kein Mensch), wird ebenfalls stillschweigend ignoriert.
--
-- GRENZE: Die Bremse je Adresse hält niemanden auf, der viele Adressen erfindet; dagegen steht nur die globale
--   Bremse. Die E-Mail-Adresse wird nicht bestätigt – eine Bewerbung belegt nicht, dass die Adresse der Person gehört.
--
-- LÖSCHUNG: Es gibt keine automatische Löschung. Laut /datenschutz werden Bewerbungen spätestens 6 Monate nach
--   Abschluss des Verfahrens gelöscht – das geschieht von Hand im Admin-Bereich („Löschen“).
begin;

create table if not exists public.xchange_team_applications (
  id           bigint generated always as identity primary key,
  role         text not null check (role in ('creator', 'mod_de', 'mod_en', 'design')),
  name         text not null check (char_length(name) between 1 and 80 and name !~ '[[:cntrl:]]'),
  email        text not null check (char_length(email) <= 254 and email = lower(email)
                                    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  discord      text not null check (char_length(discord) between 2 and 40 and discord !~ '[[:space:][:cntrl:]]'),
  age_group    text not null check (age_group in ('16-17', '18-24', '25-34', '35+')),
  hours        text not null check (hours in ('1-2', '3-5', '6+')),
  motivation   text not null check (char_length(motivation) between 80 and 1500),
  role_answer  text not null check (char_length(role_answer) between 1 and 1500),
  experience   text not null default '' check (char_length(experience) <= 1000),
  link         text not null default '' check (char_length(link) <= 300
                                    and (link = '' or link ~* '^https?://[^[:space:]<>"'']+\.[^[:space:]<>"'']+$')
                                    -- Nach dem Schema genau zwei Schrägstriche, dann der Host: Browser überspringen weitere
                                    -- / und \ (https:///a@b, https://\/a@b), der Host stünde dann woanders als hier geprüft.
                                    and (link = '' or link ~* '^https?://[^/\\]')
                                    -- kein „name@“ vor dem Host: https://xyntal.com@evil.example führt nach evil.example.
                                    -- Auch \ beendet den Host (Browser lesen ihn als /).
                                    and link !~* '^https?://[^/\\?#]*@'),
  lang         text not null default 'de' check (lang in ('de', 'en')),
  status       text not null default 'neu' check (status in ('neu', 'angenommen', 'abgelehnt')),
  created_at   timestamptz not null default now(),
  -- Design: ohne Arbeitsproben keine Bewerbung. Erfahrungsfeld gibt es nur bei der Moderation.
  constraint xchange_team_design_link check (role <> 'design' or link <> ''),
  -- Moderation erst ab 18 (Content Creator und Design ab 16)
  constraint xchange_team_mod_adult check (role not in ('mod_de', 'mod_en') or age_group <> '16-17'),
  constraint xchange_team_experience_mod check (experience = '' or role in ('mod_de', 'mod_en'))
);
create index if not exists xchange_team_applications_created_idx on public.xchange_team_applications (created_at desc);
create index if not exists xchange_team_applications_email_idx on public.xchange_team_applications (email, created_at desc);

alter table public.xchange_team_applications enable row level security;

-- Tabellenrechte: Supabase gibt neuen Tabellen zunächst alles an anon, authenticated und service_role.
revoke all on public.xchange_team_applications from public, anon, authenticated, service_role;
grant select, delete on public.xchange_team_applications to authenticated;
grant update (status) on public.xchange_team_applications to authenticated;

-- Kein direktes Einfügen: Bewerbungen laufen nur über apply_for_xchange_team()
drop policy if exists "Xchange-Team-Bewerbungen lesen (Admins)" on public.xchange_team_applications;
create policy "Xchange-Team-Bewerbungen lesen (Admins)" on public.xchange_team_applications
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "Xchange-Team-Bewerbungen bewerten (Admins)" on public.xchange_team_applications;
create policy "Xchange-Team-Bewerbungen bewerten (Admins)" on public.xchange_team_applications
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "Xchange-Team-Bewerbungen löschen (Admins)" on public.xchange_team_applications;
create policy "Xchange-Team-Bewerbungen löschen (Admins)" on public.xchange_team_applications
  for delete to authenticated using ((select public.is_admin()));

-- Bewerbung einreichen. Rückgabe immer void: Der Aufrufer erfährt nicht, ob eine Zeile entstanden ist.
create or replace function public.apply_for_xchange_team(
  p_role text, p_name text, p_email text, p_discord text, p_age_group text, p_hours text,
  p_motivation text, p_role_answer text, p_experience text, p_link text, p_consent boolean,
  p_lang text, p_website text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- Leerraum an den Rändern weg (trim() allein nimmt nur Leerzeichen). Ausdrücklich aufgezählt, weil [[:space:]]
  -- von der Sortierung der Datenbank abhängt: auch geschützte, schmale und unsichtbare Leerzeichen
  -- (U+00A0, U+1680, U+2000–U+200D, U+2028, U+2029, U+202F, U+205F, U+2060, U+3000, U+FEFF).
  v_ws          constant text := E' \t\n\r\x0B\x0C'
    || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\200B\200C\200D\2028\2029\202F\205F\2060\3000\FEFF';
  v_role        text := coalesce(p_role, '');
  v_name        text := btrim(coalesce(p_name, ''), v_ws);
  v_email       text := lower(btrim(coalesce(p_email, ''), v_ws));
  v_discord     text := ltrim(btrim(coalesce(p_discord, ''), v_ws), '@');
  v_motivation  text := btrim(coalesce(p_motivation, ''), v_ws);
  v_answer      text := btrim(coalesce(p_role_answer, ''), v_ws);
  v_experience  text := btrim(coalesce(p_experience, ''), v_ws);
  v_link        text := btrim(coalesce(p_link, ''), v_ws);
  v_lang        text := case when p_lang = 'en' then 'en' else 'de' end;
begin
  -- Honeypot: Bots füllen das unsichtbare Feld. Still ignorieren.
  if btrim(coalesce(p_website, ''), v_ws) <> '' then return; end if;

  if v_role not in ('creator', 'mod_de', 'mod_en', 'design') then
    raise exception 'XCHANGE_TEAM_INVALID:role' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'XCHANGE_TEAM_INVALID:name' using errcode = '22023';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'XCHANGE_TEAM_INVALID:email' using errcode = '22023';
  end if;
  if char_length(v_discord) not between 2 and 40 or v_discord ~ '[[:space:][:cntrl:]]'
     or translate(v_discord, v_ws, '') <> v_discord then
    raise exception 'XCHANGE_TEAM_INVALID:discord' using errcode = '22023';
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
  -- Link: nur http(s). Ohne Schema wird https:// ergänzt; jedes andere Schema (javascript:, data:, ftp:// …) fällt durch.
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

  -- Grober Schutz gegen Massen-Einsendungen (siehe Kopf): harte Obergrenze je Stunde
  if (select count(*) from public.xchange_team_applications where created_at > now() - interval '60 minutes') >= 200 then
    raise exception 'XCHANGE_TEAM_RATE' using errcode = '53400';
  end if;

  -- Je Adresse: gleichzeitige Aufrufe nacheinander, dann doppelte und zu viele still ignorieren
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended('xchange_team:' || v_email, 0));
  if exists (select 1 from public.xchange_team_applications
             where email = v_email and role = v_role and created_at > now() - interval '24 hours')
     or (select count(*) from public.xchange_team_applications
         where email = v_email and created_at > now() - interval '24 hours') >= 4 then
    return;
  end if;

  insert into public.xchange_team_applications
    (role, name, email, discord, age_group, hours, motivation, role_answer, experience, link, lang)
  values
    (v_role, v_name, v_email, v_discord, p_age_group, p_hours, v_motivation, v_answer, v_experience, v_link, v_lang);
end;
$$;
revoke execute on function public.apply_for_xchange_team(text, text, text, text, text, text, text, text, text, text, boolean, text, text) from public, service_role;
grant execute on function public.apply_for_xchange_team(text, text, text, text, text, text, text, text, text, text, boolean, text, text) to anon, authenticated;

commit;
