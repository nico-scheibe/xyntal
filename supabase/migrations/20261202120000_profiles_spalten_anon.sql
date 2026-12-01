-- Interne Profil-Spalten für nicht angemeldete Besucher (Rolle anon) sperren.
--
-- Warum das nötig ist: 20261117140000_profiles_grants_zurueck.sql erteilt
-- "grant select on public.profiles to anon, authenticated" auf die ganze Tabelle. Mit dem
-- öffentlichen Anon-Schlüssel aus public/config.js liefert
--   GET /rest/v1/profiles?select=*
-- deshalb alle Spalten jedes sichtbaren Profils -- auch is_admin, is_premium, plan,
-- is_beta_tester, banned, banned_until und review_locked. Sichtbar sind auch Profile von
-- 16- und 17-Jährigen. Welche ZEILEN sichtbar sind, regelt weiter die Policy "Profile lesen"
-- (20261127150000_profile_public_with_card.sql); diese Datei ändert nur, welche SPALTEN
-- anon lesen darf.
--
-- Was sich ändert:
--   anon          liest nur noch die Spalten der Liste unten (Inhaltsfelder, Bildpfade,
--                 is_public, status, created_at, is_verified).
--   authenticated bleibt unverändert (select auf alle Spalten). Nach dem Login lesen viele
--                 Stellen das eigene Profil mit select("*"), und der Adminbereich liest
--                 banned usw. von anderen. Das wird getrennt angegangen.
--
-- Folge für Abfragen: Mit Spaltenrechten scheitert "select=*" als anon mit 42501
-- (permission denied). Jede Abfrage, die als anon laufen kann, braucht eine ausdrückliche
-- Spaltenliste. status, is_public und created_at bleiben frei, weil PostgREST für Filter und
-- Sortierung (.neq("status","rejected"), order("created_at")) ein Leserecht auf die Spalte
-- braucht.
--
-- Die Liste ist abgeglichen mit dem, was als anon wirklich gelesen wird:
--   public/pages/mitglieder.js:8   id, name, avatar_path; Filter status, Sortierung created_at.
--                                  Badges (is_verified, is_admin, is_premium) kommen aus der
--                                  Karte von get_member_cards() (security definer).
--   public/pages/community.js:16, 153, 154, 163
--                                  Einbettung author:profiles!…(id, name, headline, avatar_path)
--   Policy "Xyntal Profilbilder lesen" auf storage.objects (supabase/005_profile_avatars.sql):
--                                  p.avatar_path -- läuft mit den Rechten des Aufrufers.
--   Policy "Xyntal Banner lesen" auf storage.objects (20261107120000_card_banners_premium.sql):
--                                  p.banner_path -- ebenso.
-- Alle anderen Lesestellen der Website laufen mit dem Token des angemeldeten Mitglieds
-- (authenticated) oder über security-definer-Funktionen und hängen nicht an diesen Rechten.
-- Die Policies auf profiles selbst ("Profile lesen" nutzt banned, banned_until) brauchen kein
-- Spaltenrecht: RLS-Ausdrücke der eigenen Tabelle prüft Postgres nicht gegen Spaltenrechte.
--
-- Reihenfolge: ERST den Website-Stand mit der Spaltenliste in public/pages/mitglieder.js
-- ausliefern, DANN diese Datei einspielen. Der ältere Stand (select("*")) zeigt Besuchern
-- ohne Konto nach dem Einspielen eine Fehlermeldung statt der Mitgliederliste.
--
-- Neue Spalten auf profiles sind für anon ab jetzt gesperrt, bis sie hier ausdrücklich
-- freigegeben werden.
--
-- avatar_item: Die Spalte existiert auf der laufenden Datenbank nicht (siehe
-- 20261117140000_profiles_grants_zurueck.sql). Der do-Block gibt sie frei, falls sie da ist.
--
-- Nach 20261127150000_profile_public_with_card.sql; darf mehrfach laufen.

begin;

-- Nimmt anon das Leserecht auf die ganze Tabelle UND alle früheren Spaltenrechte.
revoke select on public.profiles from anon;

grant select (id, name, headline, about, phase, category, offer, seek,
              linkedin, instagram, website, avatar_path, banner_path,
              is_public, status, created_at, is_verified)
  on public.profiles to anon;

do $$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'profiles'
                and column_name = 'avatar_item') then
    execute 'grant select (avatar_item) on public.profiles to anon';
  end if;
end $$;

-- Selbstprüfung: Bleibt eine andere Spalte für anon lesbar (etwa über ein Recht an PUBLIC,
-- das der revoke oben nicht trifft), bricht die Migration ab und ändert nichts.
do $$
declare
  offen text;
begin
  select string_agg(a.attname, ', ' order by a.attname) into offen
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and a.attname not in ('id', 'name', 'headline', 'about', 'phase', 'category', 'offer', 'seek',
                           'linkedin', 'instagram', 'website', 'avatar_path', 'banner_path',
                           'is_public', 'status', 'created_at', 'is_verified', 'avatar_item')
     and has_column_privilege('anon', a.attrelid, a.attnum, 'select');
  if offen is not null then
    raise exception 'profiles: anon darf weiter lesen: %', offen;
  end if;
  if not has_table_privilege('authenticated', 'public.profiles', 'select') then
    raise exception 'profiles: authenticated hat das Leserecht auf die Tabelle verloren';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
