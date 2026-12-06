-- Wunsch-Links (xyntal.com/name) dürfen auch ä, ö und ü enthalten, z. B. xyntal.com/jürgen.
-- Bisher galt überall '^[a-z0-9][a-z0-9_-]{2,19}$', neu '^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$' (weiter 3–20 Zeichen;
-- ß und andere Sonderzeichen bleiben draußen, Großbuchstaben macht lower() bzw. die Website vorher klein).
--
-- Das alte Muster steht in rund 20 Funktionen (Karte speichern, öffentliche Karte, Einladungen, eigene Seite …), die
-- schon oft neu geschrieben wurden. Statt alle abzuschreiben, nimmt Block 3 die LAUFENDE Fassung jeder Funktion in
-- public, die das alte Muster enthält (pg_get_functiondef), tauscht nur das Muster und spielt sie wieder ein.
-- CREATE OR REPLACE behält Besitzer und Rechte. Die NOTICE-Zeilen nennen jede geänderte Funktion.
--
-- Verwechslungsschutz: Namen, die sich nur durch Umlaute unterscheiden, gelten als derselbe Link. Wer muller oder
-- mueller hat, blockiert müller (und umgekehrt), damit niemand xyntal.com/nicö neben xyntal.com/nico stellt.
-- Umlaut-Fassungen gesperrter Namen (xyntäl, ädmin, für-dich …) sind ebenfalls gesperrt.
-- Projekt-Links (/name-projekttitel) bleiben ASCII: ä/ö/ü im Namen werden dort zu ae/oe/ue, wie beim Titel schon.
--
-- Vorher prüfen: nichts – bestehende Namen sind reines ASCII, die neuen Indizes und die Prüfung passen zu allen.
-- Nur als supabase_admin ausführen (Besitzer der Funktionen). Läuft als Transaktion.
begin;

-- 1) Spaltenprüfung auf waitlist_cards.handle (Name vom System vergeben, daher gesucht)
do $$
declare r record;
begin
  for r in select conname from pg_constraint
    where conrelid = 'public.waitlist_cards'::regclass and contype = 'c'
      and position('[a-z0-9][a-z0-9_-]{2,19}' in pg_get_constraintdef(oid)) > 0
  loop
    execute format('alter table public.waitlist_cards drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.waitlist_cards add constraint waitlist_cards_handle_check
  check (handle is null or handle ~ '^[a-z0-9äöü][a-z0-9äöü_-]{2,19}$');

-- 2) Verwechslungsschutz: gleich bis auf Umlaute (ü = u bzw. ü = ue)
create or replace function public.handle_lookalike(a text, b text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select a = b
      or pg_catalog.translate(a, 'äöü', 'aou') = pg_catalog.translate(b, 'äöü', 'aou')
      or pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(a, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue')
       = pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(b, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue');
$$;
-- Ohne revoke: der Trigger unten läuft beim direkten Ändern des Links mit den Rechten von authenticated.
-- Auch für Schreibwege ohne Vorprüfung (Admin, gleichzeitiges Speichern): die Datenbank lässt keinen Doppelgänger zu
create unique index if not exists waitlist_cards_handle_aou_key
  on public.waitlist_cards (translate(handle, 'äöü', 'aou')) where handle is not null;
create unique index if not exists waitlist_cards_handle_aeoeue_key
  on public.waitlist_cards (replace(replace(replace(handle, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue')) where handle is not null;

-- 3) Alle Funktionen mit dem alten Muster; die Vorprüfung „schon vergeben“ beim Speichern zählt Doppelgänger mit,
--    sonst liefe das Speichern in den Index oben und verwürfe die ganze Karte statt nur den Link.
do $$
declare
  r record;
  v_def text;
  v_count int := 0;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p') and position('[a-z0-9][a-z0-9_-]{2,19}' in p.prosrc) > 0
  loop
    v_def := replace(pg_get_functiondef(r.oid), '[a-z0-9][a-z0-9_-]{2,19}', '[a-z0-9äöü][a-z0-9äöü_-]{2,19}');
    v_def := replace(v_def, 'from public.waitlist_cards where handle = v_handle and',
                            'from public.waitlist_cards where public.handle_lookalike(handle, v_handle) and');
    execute v_def;
    raise notice 'Wunsch-Link mit Umlauten: %', r.oid::regprocedure;
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then raise exception 'Keine Funktion mit dem alten Wunsch-Link-Muster gefunden.'; end if;
end $$;

-- 4) Gesperrte Namen: Liste wie in 20261210130000_reserve_kooperationen_handles.sql; neu sind die Umlaut-Fassungen
--    dieser Seiten und der festen Liste aus save_my_card (016_account_cards.sql)
create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_pages constant text[] := array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen'];
  v_names constant text[] := array[
      'admin', 'api', 'app', 'about', 'beta', 'bestaetigt', 'blog', 'datenschutz', 'demo', 'help', 'hilfe', 'impressum',
      'karte', 'login', 'logout', 'mail', 'meine-karte', 'mitglieder', 'mitglied-werden', 'nachrichten', 'news', 'passwort-neu',
      'preise', 'pricing', 'profil', 'projekte', 'register', 'settings', 'signup', 'support', 'team', 'warteliste', 'www',
      'xyntal', 'boerse', 'community', 'events'];
begin
  if NEW.handle is not null and NEW.handle = any (v_pages) then
    raise exception 'Dieser Link gehört zu einer Seite von Xyntal. Bitte wähle einen anderen.' using errcode = '23514';
  end if;
  if NEW.handle ~ '[äöü]' and exists (select 1 from unnest(v_pages || v_names) as r(name) where public.handle_lookalike(NEW.handle, r.name)) then
    raise exception 'Dieser Link ist für Xyntal reserviert. Bitte wähle einen anderen.' using errcode = '23514';
  end if;
  return NEW;
end;
$$;
revoke all on function public.reject_page_handles() from public;

-- 5) Projekt-Links bleiben ASCII (projects_share_slug_format): Umlaute im Namen wie beim Titel umschreiben
do $$
declare
  v_old constant text := 'v_base := coalesce(v_handle,''projekt'')';
  v_def text := pg_get_functiondef('public.assign_project_share_slug()'::regprocedure);
begin
  if position(v_old in v_def) = 0 then
    raise exception 'assign_project_share_slug weicht von 20261028210000 ab – bitte von Hand anpassen.';
  end if;
  execute replace(v_def, v_old,
    'v_base := coalesce(replace(replace(replace(v_handle, ''ä'', ''ae''), ''ö'', ''oe''), ''ü'', ''ue''),''projekt'')');
end $$;

commit;
