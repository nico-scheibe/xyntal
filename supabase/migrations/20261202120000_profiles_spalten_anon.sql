-- Profil-Spalten für nicht angemeldete Besucher (Rolle anon) auf das Nötige beschränken.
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
--   anon          liest nur noch id, name, headline, avatar_path, banner_path, status, created_at.
--                 Gesperrt sind damit die internen Spalten (is_admin, is_premium, plan,
--                 is_beta_tester, banned, banned_until, review_locked) und alle Spalten, die
--                 ohne Login niemand direkt abfragt: about, phase, category, offer, seek,
--                 linkedin, instagram, website, is_public, is_verified (und avatar_item, falls
--                 die Spalte existiert). Was die öffentliche Karte davon zeigt, liefern weiter
--                 get_member_cards() und get_public_card() (security definer).
--   authenticated bleibt in dieser Datei unverändert. Nach dem Login lesen viele Stellen das
--                 eigene Profil mit internen Feldern, und der Adminbereich liest banned usw.
--                 von anderen. Das regelt Teil 2:
--                 20261203120000_profiles_spalten_authenticated.sql (nur noch Inhaltsspalten,
--                 interne Felder über get_my_profile() / admin_member_flags()).
--
-- Folge für Abfragen: Mit Spaltenrechten scheitert "select=*" als anon mit 42501
-- (permission denied). Jede Abfrage, die als anon laufen kann, braucht eine ausdrückliche
-- Spaltenliste. status und created_at bleiben frei, weil PostgREST für Filter und Sortierung
-- (.neq("status","rejected"), order("created_at")) ein Leserecht auf die Spalte braucht.
--
-- Die Liste ist abgeglichen mit dem, was als anon gelesen wird -- jede Spalte hat einen Leser:
--   public/pages/mitglieder.js:10  id, name, avatar_path; Filter status, Sortierung created_at.
--                                  Badges (is_verified, is_admin, is_premium) kommen aus der
--                                  Karte von get_member_cards().
--   public/pages/community.js:16   Einbettung author:profiles!…(id, name, headline, avatar_path)
--   public/pages/community.js:153, 154, 163
--                                  Einbettung author:profiles!…(id, name, avatar_path)
--   Policy "Xyntal Profilbilder lesen" auf storage.objects (supabase/005_profile_avatars.sql):
--                                  p.avatar_path -- läuft mit den Rechten des Aufrufers.
--   Policy "Xyntal Banner lesen" auf storage.objects (20261107120000_card_banners_premium.sql):
--                                  p.banner_path -- ebenso.
-- Alle anderen Lesestellen der Website (auch public/app/assets) laufen mit dem Token des
-- angemeldeten Mitglieds (authenticated) oder über security-definer-Funktionen und hängen
-- nicht an diesen Rechten. Views auf profiles und Funktionen ohne security definer, die
-- profiles lesen, gibt es nicht.
-- Die Policies auf profiles selbst ("Profile lesen" nutzt is_public, banned, banned_until)
-- brauchen kein Spaltenrecht: RLS-Ausdrücke der eigenen Tabelle prüft Postgres nicht gegen
-- Spaltenrechte.
--
-- Reihenfolge: ERST den Website-Stand mit der Spaltenliste in public/pages/mitglieder.js
-- ausliefern, DANN diese Datei einspielen. Der ältere Stand (select("*")) zeigt Besuchern
-- ohne Konto nach dem Einspielen eine Fehlermeldung statt der Mitgliederliste.
--
-- Neue Spalten auf profiles sind für anon ab jetzt gesperrt, bis sie hier ausdrücklich
-- freigegeben werden. Braucht eine Seite ohne Login eine weitere Spalte: hier freigeben UND
-- die Liste in der Selbstprüfung unten, in supabase/schema.sql und in
-- tests/profiles_spalten_anon.sql nachziehen.
--
-- NICHT ZURÜCKSETZEN: 20261117140000_profiles_grants_zurueck.sql und ältere Stände von
-- supabase/schema.sql erteilen anon wieder select auf die ganze Tabelle. Wer eine davon
-- später noch einmal einspielt, muss diese Datei danach erneut ausführen.
--
-- Nach 20261127150000_profile_public_with_card.sql; darf mehrfach laufen.

begin;

-- Nimmt anon das Leserecht auf die ganze Tabelle UND alle früheren Spaltenrechte.
revoke select on public.profiles from anon;

grant select (id, name, headline, avatar_path, banner_path, status, created_at)
  on public.profiles to anon;

-- Selbstprüfung: Stimmt der Stand danach nicht genau, bricht die Migration ab und ändert nichts.
do $$
declare
  soll constant text := 'avatar_path, banner_path, created_at, headline, id, name, status';
  ist text;
begin
  -- 1) anon liest genau die sieben Spalten: keine weitere (etwa über ein Recht an PUBLIC,
  --    das der revoke oben nicht trifft) und keine weniger.
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') into ist
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('anon', a.attrelid, a.attnum, 'select');
  if ist <> soll then
    raise exception 'profiles: anon liest [%], erwartet ist genau [%]', ist, soll;
  end if;
  -- 2) anon schreibt nichts (Stand aus 20261117140000_profiles_grants_zurueck.sql).
  if has_table_privilege('anon', 'public.profiles', 'insert, update, delete, truncate, references, trigger')
     or has_any_column_privilege('anon', 'public.profiles', 'insert, update, references') then
    raise exception 'profiles: anon hat ein Schreibrecht (insert/update/delete/truncate/references/trigger)';
  end if;
  -- 3) authenticated liest weiter. Geprüft wird die Spalte id, nicht die ganze Tabelle: Nach Teil 2
  --    (20261203120000_profiles_spalten_authenticated.sql) hat authenticated nur noch Spaltenrechte,
  --    und ein erneuter Lauf dieser Datei darf daran nicht scheitern.
  if not has_column_privilege('authenticated', 'public.profiles', 'id', 'select') then
    raise exception 'profiles: authenticated hat das Leserecht verloren';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
