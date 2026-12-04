-- Profil-Spalten für angemeldete Konten (Rolle authenticated) auf die Inhaltsspalten beschränken.
-- Teil 2 zu 20261202120000_profiles_spalten_anon.sql (dort: Besucher ohne Konto).
--
-- Warum das nötig ist: 20261117140000_profiles_grants_zurueck.sql erteilt
-- "grant select on public.profiles to anon, authenticated" auf die ganze Tabelle. Teil 1 hat das
-- für anon zurückgenommen, authenticated blieb. Ein Konto ist in Sekunden angelegt; mit seinem
-- Token liefert
--   GET /rest/v1/profiles?select=id,name,is_admin,banned,banned_until,plan
-- für jedes sichtbare Profil auch is_admin, is_premium, plan, is_beta_tester, banned,
-- banned_until und review_locked -- also die Liste der Admins, wer zahlt und wer gesperrt ist
-- oder war. Sichtbar sind auch Profile von 16- und 17-Jährigen. Welche ZEILEN sichtbar sind,
-- regeln weiter die Policies auf profiles; diese Datei ändert nur, welche SPALTEN authenticated
-- direkt lesen darf.
--
-- Spaltenrechte können nicht zwischen der eigenen und einer fremden Zeile unterscheiden. Deshalb:
--   authenticated liest direkt nur noch die Inhaltsspalten: die 17 festen id, name, headline, about,
--                 phase, category, offer, seek, linkedin, instagram, website, avatar_path, banner_path,
--                 is_public, status, created_at, is_verified -- und avatar_item, FALLS es die Spalte
--                 gibt (dann 18).
--                 avatar_item ist optional: Die Spalte entsteht in 20261115120000_avatar_items.sql, und
--                 die ist auf der laufenden Datenbank nie eingespielt worden (Stand 2026-12-02). Fest
--                 genannt brach diese Datei dort mit "column does not exist" ab. Wie in
--                 20261117140000_profiles_grants_zurueck.sql gibt ein do-Block avatar_item nur frei, wenn
--                 die Spalte existiert; die Selbstprüfung erwartet sie genau dann. Wird 20261115120000
--                 später eingespielt, danach diese Datei erneut ausführen (sonst bleibt avatar_item für
--                 authenticated gesperrt; public/avatars.js liest sie fremder Profile).
--                 Gesperrt sind is_admin, is_premium, plan, is_beta_tester, banned, banned_until,
--                 review_locked -- in JEDER Zeile, auch in der eigenen.
--   get_my_profile()      liefert die EIGENE Zeile mit allen Spalten (security definer). Es gilt
--                 dieselbe Regel wie bisher beim direkten Lesen der eigenen Zeile: Sie ist auch
--                 für ein gesperrtes Mitglied lesbar ("Profile lesen", Zweig id = auth.uid()),
--                 aber nur mit bestätigtem zweitem Faktor (restriktive Policy "2FA erzwingen",
--                 public.mfa_ok()). Kein Argument, also kein Orakel über fremde Konten.
--   admin_member_flags()  liefert Admins id, is_verified, is_beta_tester, banned, banned_until
--                 aller Profile (security definer, wirft wie admin_members() 'Nur für Admins.').
--                 admin_members() bleibt unverändert: Ein anderer Rückgabetyp bräuchte drop + create.
--   Upload-Policies       "Xyntal eigenes Profilbild hochladen", "Xyntal eigenes Banner hochladen"
--                 und "Xyntal Seitenbild hochladen" auf storage.objects lesen is_premium, is_admin,
--                 plan, banned und banned_until der eigenen Zeile -- mit den Rechten des Aufrufers.
--                 Sie fragen jetzt get_my_profile() statt der Tabelle; die Bedingungen sind
--                 wortgleich übernommen. Ohne diese Änderung scheiterte nach dem revoke JEDER
--                 Upload in diese drei Eimer mit 42501.
--   anon          bleibt beim Stand aus Teil 1 (sieben Spalten).
--   Update-Rechte von authenticated fasst diese Datei nicht an (kein grant/revoke update). Die Selbstprüfung
--                 hält sie vor dem revoke fest und verlangt danach genau denselben Stand -- ohne feste
--                 Liste, weil der laufende Stand nicht sicher bekannt ist (13 oder 14 Spalten, je nachdem,
--                 ob avatar_item existiert). Sie bricht aber ab, wenn authenticated eine Spalte außerhalb
--                 von about, avatar_path, banner_path, category, headline, instagram, is_public, linkedin,
--                 name, offer, phase, seek, website (und avatar_item, falls vorhanden) ändern darf -- etwa
--                 is_verified, status, id, created_at oder eine der sieben internen Spalten.
--
-- Folge für Abfragen: Mit Spaltenrechten scheitert als authenticated "select=*", ein leeres
-- .select() nach .update() (PostgREST verlangt dann alle Spalten zurück) und jede Abfrage, die
-- eine gesperrte Spalte nennt -- auch nur als Filter oder Sortierung -- mit 42501 (permission
-- denied). Jede Abfrage auf profiles braucht eine ausdrückliche Liste aus den freigegebenen Spalten.
--
-- Wer die internen Spalten liest, und woher jetzt (jede Stelle hat den Rückfall auf den alten Weg
-- NUR, solange die Funktion fehlt: PostgREST-Code PGRST202 bzw. HTTP 404):
--   public/app.js:158              myProfile(): get_my_profile(); genutzt von currentMember()
--                                  (public/app.js:170, damit von jeder Seite, die das eigene Profil
--                                  braucht: is_admin, is_premium, plan, is_beta_tester, banned, …),
--                                  public/link-editor.js:188 und public/pages/profil.js:239.
--   public/account-menu.js:299     get_my_profile() (name, avatar_path, is_admin)
--   public/page-editor.js:1329     get_my_profile() (is_premium, is_admin)
--   public/invite.js:26            get_my_profile() (is_admin), per fetch
--   public/demo-app.js:35          get_my_profile() (is_beta_tester), per fetch
--   hosting/daki/media-store.cjs:124  get_my_profile() (is_admin, banned, banned_until), per fetch
--                                  mit dem Token des Mitglieds. Antwortet die Profilabfrage nicht
--                                  mit 200, antwortet der Dienst 502; kommt keine Zeile zurück
--                                  (zweiter Faktor fehlt), 403 "mfa required" -- in beiden Fällen
--                                  wird die Sperre nicht übersprungen.
--   public/pages/admin.js:47       admin_member_flags() (is_verified, is_beta_tester, banned,
--                                  banned_until aller Mitglieder)
--   storage.objects                die drei Upload-Policies oben: get_my_profile()
-- Wer direkt aus der Tabelle liest, nutzt nur freigegebene Spalten:
--   public/pages/profil.js:221     update … select(id, name, headline, about, phase, category, offer,
--                                  seek, linkedin, instagram, website, is_public, status)
--   public/avatars.js:423, 453, 545   avatar_path bzw. avatar_item, dazu status
--   public/meine-karte.js:127      banner_path
--   public/notifications.js:34, 105   id, status bzw. id, name
--   public/pages/mitglieder.js:10  id, name, avatar_path; Filter status, Sortierung created_at
--   public/pages/admin-medienprotokoll.js:53   id, name
--   public/pages/community.js:16, 153, 154, 163   Einbettung author:profiles!…(id, name, headline, avatar_path)
--   public/app/assets/index-CVqqr-rw.js   (Build ohne Quelltext im Repo) Mitgliederliste: id, name,
--                                  headline, about, phase, category, offer, seek, avatar_path, is_public,
--                                  status, created_at; Filter status, Sortierung created_at.
--                                  Die eigene Zeile las der Build mit select("*") -- im Bundle direkt
--                                  auf get_my_profile() mit demselben Rückfall umgestellt (einzige
--                                  von Hand geänderte Stelle dort; geht bei einem neuen Build verloren,
--                                  dann im Quelltext der App nachziehen).
--   Policy "Nachrichten senden" auf public.messages: id, status
--   Policies "Xyntal Profilbilder lesen" / "Xyntal Banner lesen" auf storage.objects: avatar_path, banner_path
-- Views auf profiles und Funktionen ohne security definer, die profiles lesen, gibt es nicht;
-- profiles ist nicht in Realtime. Security-definer-Funktionen (is_admin(), me_banned(),
-- get_member_cards(), get_public_card(), admin_members() …) laufen mit den Rechten des Eigentümers
-- und hängen nicht an diesen Rechten.
-- Die Policies auf profiles selbst ("Profile lesen" nutzt banned, banned_until) brauchen kein
-- Spaltenrecht: RLS-Ausdrücke der eigenen Tabelle prüft Postgres nicht gegen Spaltenrechte.
-- Policies ANDERER Tabellen dagegen schon. Die Selbstprüfung unten bricht deshalb ab, wenn
-- irgendeine Policy außerhalb von profiles noch direkt eine gesperrte Spalte liest.
--
-- Reihenfolge:
--   1) 20261202120000_profiles_spalten_anon.sql (Teil 1) muss eingespielt sein -- die
--      Selbstprüfung unten verlangt für anon genau dessen sieben Spalten.
--   2) ERST den Website-Stand ausliefern, der get_my_profile() / admin_member_flags() mit Rückfall
--      nutzt (Website UND hosting/daki/media-store.cjs), DANN diese Datei einspielen. Der ältere
--      Stand liest is_admin usw. direkt: Nach dem Einspielen sähe dort niemand mehr sein Profil
--      (select("*") scheitert), und der Upload-Dienst würde die Sperre nicht mehr erkennen.
--
-- REGEL FÜR NEUE SPALTEN: get_my_profile() gibt "setof public.profiles" zurück und liefert damit
-- JEDE künftige Spalte der eigenen Zeile sofort an das Mitglied aus -- ohne dass jemand diese Datei
-- anfasst. Was das Mitglied selbst nicht sehen darf (Moderationsnotizen, interne Bewertungen,
-- Meldungen anderer, Risiko-Kennzeichen), gehört deshalb NICHT in profiles, sondern in eine eigene
-- Tabelle ohne Rechte für authenticated. Soll so etwas doch in profiles stehen, muss
-- get_my_profile() vorher auf eine feste Rückgabeliste umgestellt werden (returns table (…), drop +
-- create) -- sonst ist die Spalte mit dem Einspielen für das Mitglied lesbar.
--
-- Neue Spalten auf profiles sind für authenticated (und anon) beim direkten Lesen ab jetzt gesperrt,
-- bis sie hier ausdrücklich freigegeben werden; die eigene Zeile bekommt sie über die Funktion. Braucht
-- eine Seite eine weitere Spalte fremder Profile: hier freigeben UND die Liste in der
-- Selbstprüfung unten, in supabase/schema.sql, in tests/profiles_spalten_authenticated.sql und in
-- tests/profiles-authenticated-client.cjs nachziehen.
--
-- NICHT ZURÜCKSETZEN: 20261117140000_profiles_grants_zurueck.sql und ältere Stände von
-- supabase/schema.sql erteilen authenticated (und anon) wieder select auf die ganze Tabelle. Wer
-- eine davon später noch einmal einspielt, muss danach Teil 1 und diese Datei erneut ausführen.
-- Dasselbe gilt für die älteren Fassungen der drei Upload-Policies (20261107170000_avatar_video.sql,
-- 20261107190000_banner_limits_table.sql, 20261108220000_page_media_admin.sql): Sie lesen wieder
-- die Tabelle und scheitern dann mit 42501 -- diese Datei danach erneut ausführen.
--
-- Nach 20261202120000_profiles_spalten_anon.sql; darf mehrfach laufen.

begin;

-- ---------- 0) Voraussetzungen ----------
do $$ begin
  if to_regprocedure('public.mfa_ok()') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.ban_active(boolean,timestamptz)') is null
     or to_regprocedure('public.avatar_video_limit_bytes(text,boolean)') is null
     or to_regprocedure('public.avatar_animated_limit_bytes(text,boolean)') is null
     or to_regprocedure('public.banner_video_limit_bytes(text,boolean)') is null then
    raise exception 'Erst mfa_ok/is_admin (017_security.sql, 20261118250000), ban_active (20261103180000) und die Limit-Funktionen (20261107170000, 20261107190000) einspielen, dann diese Migration.';
  end if;
end $$;

-- ---------- 1) Eigene Zeile mit allen Spalten ----------
-- Dieselbe Regel wie bisher beim direkten Lesen: eigene Zeile (auch gesperrt), nur mit bestätigter
-- 2FA-Sitzung. Ohne Anmeldung (auth.uid() ist null) kommt nichts zurück.
create or replace function public.get_my_profile()
returns setof public.profiles language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = auth.uid() and public.mfa_ok();
$$;
-- service_role behält ein Ausführungsrecht, falls die Standardrechte der Datenbank es erteilen. Das ist
-- ohne Belang: service_role umgeht den Zeilenschutz ohnehin, und ohne auth.uid() liefert die Funktion nichts.
revoke execute on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;

-- ---------- 2) Admin: Kennzeichen und Sperrstatus aller Profile ----------
-- is_admin() prüft Admin-Kennzeichen, Sperre und zweiten Faktor (20261118250000_is_admin_sperre.sql).
create or replace function public.admin_member_flags()
returns table (id uuid, is_verified boolean, is_beta_tester boolean, banned boolean, banned_until timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Nur für Admins.';
  end if;
  return query
    select p.id, p.is_verified, p.is_beta_tester, p.banned, p.banned_until
      from public.profiles p;
end;
$$;
-- service_role: wie oben; ohne auth.uid() ist is_admin() falsch, die Funktion wirft.
revoke execute on function public.admin_member_flags() from public, anon;
grant execute on function public.admin_member_flags() to authenticated;

-- ---------- 3) Upload-Policies: eigene Zeile aus get_my_profile() statt aus der Tabelle ----------
-- Bedingungen wortgleich zu den laufenden Fassungen (20261107170000_avatar_video.sql,
-- 20261107190000_banner_limits_table.sql, 20261108220000_page_media_admin.sql). Geändert ist nur
-- die Quelle: "from public.get_my_profile() p" ersetzt "from public.profiles p where p.id = auth.uid()".
-- Fail-closed: Liefert die Funktion keine Zeile (nicht angemeldet, zweiter Faktor fehlt), ist das
-- exists falsch und der Upload abgelehnt -- wie bisher, als die Leseregel die Zeile verbarg.
drop policy if exists "Xyntal eigenes Profilbild hochladen" on storage.objects;
create policy "Xyntal eigenes Profilbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|gif|webp|mp4|webm)$')
  and exists (
    select 1 from public.get_my_profile() p
     where (storage.objects.name ~ '\.jpg$' or p.is_premium)
       and (storage.objects.name ~ '\.jpg$'
            or p.is_admin
            or (storage.objects.name ~ '\.(mp4|webm)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.avatar_video_limit_bytes(p.plan, p.is_admin), 9223372036854775807))
            or (storage.objects.name ~ '\.(gif|webp)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.avatar_animated_limit_bytes(p.plan, p.is_admin), 9223372036854775807)))
  )
);

drop policy if exists "Xyntal eigenes Banner hochladen" on storage.objects;
create policy "Xyntal eigenes Banner hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'banners'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$')
  and exists (
    select 1 from public.get_my_profile() p
     where p.is_premium
       and (storage.objects.name ~ '\.(jpg|png)$'
            or p.is_admin
            or (storage.objects.name ~ '\.(mp4|webm)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.banner_video_limit_bytes(p.plan, p.is_admin), 9223372036854775807))
            or (storage.objects.name ~ '\.(gif|webp)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.avatar_animated_limit_bytes(p.plan, p.is_admin), 9223372036854775807)))
  )
);

drop policy if exists "Xyntal Seitenbild hochladen" on storage.objects;
create policy "Xyntal Seitenbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'page-media'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$')
  and exists (
    select 1 from public.get_my_profile() p
     where not public.ban_active(p.banned, p.banned_until)
       and (coalesce(p.is_admin, false)
            or coalesce((storage.objects.metadata->>'size')::bigint, 0)
               <= case when storage.objects.name ~ '\.(mp4|webm)$' then 15728640 else 3145728 end)
  )
);

-- ---------- 4) Spaltenrechte ----------
-- Update-Spalten von authenticated VOR dem revoke festhalten (nur für diese Transaktion); die
-- Selbstprüfung verlangt danach denselben Stand.
do $$ begin
  perform set_config('xyntal.profiles_update_vorher',
    (select coalesce(string_agg(a.attname, ', ' order by a.attname), '')
       from pg_attribute a
      where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated', a.attrelid, a.attnum, 'update')),
    true);
end $$;

-- Nimmt authenticated das Leserecht auf die ganze Tabelle UND alle früheren Spaltenrechte zum Lesen.
-- Update-Rechte bleiben, wie sie sind (revoke select nimmt kein update).
revoke select on public.profiles from authenticated;

grant select (id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website,
              avatar_path, banner_path, is_public, status, created_at, is_verified)
  on public.profiles to authenticated;

-- avatar_item nur, wenn die Spalte existiert (live fehlt sie, siehe Kopf).
do $$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'profiles'
                and column_name = 'avatar_item') then
    execute 'grant select (avatar_item) on public.profiles to authenticated';
  end if;
end $$;

-- ---------- 5) Selbstprüfung ----------
-- Stimmt der Stand danach nicht genau, bricht die Migration ab und ändert nichts.
do $$
declare
  fest constant text[] := array['id', 'name', 'headline', 'about', 'phase', 'category', 'offer', 'seek', 'linkedin',
    'instagram', 'website', 'avatar_path', 'banner_path', 'is_public', 'status', 'created_at', 'is_verified'];
  soll_lesen text;
  soll_anon constant text := 'avatar_path, banner_path, created_at, headline, id, name, status';
  soll_update text := current_setting('xyntal.profiles_update_vorher', true);
  intern constant text[] := array['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked'];
  ist text;
  c text;
  f regprocedure;
  n int;
begin
  -- Sollwert: die 17 festen Spalten, dazu avatar_item, falls es die Spalte gibt. Sortiert wie attname (Kollation C).
  select string_agg(c2, ', ' order by c2 collate "C") into soll_lesen
    from unnest(fest || case when exists (select 1 from information_schema.columns
                                            where table_schema = 'public' and table_name = 'profiles'
                                              and column_name = 'avatar_item')
                             then array['avatar_item'] else array[]::text[] end) c2;
  -- 1) authenticated liest genau diese Spalten: keine weitere (etwa über ein Recht an PUBLIC,
  --    das der revoke oben nicht trifft) und keine weniger.
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') into ist
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attnum, 'select');
  if ist <> soll_lesen then
    raise exception 'profiles: authenticated liest [%], erwartet ist genau [%]', ist, soll_lesen;
  end if;
  -- 2) anon liest weiter genau die sieben Spalten aus Teil 1 (20261202120000).
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') into ist
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('anon', a.attrelid, a.attnum, 'select');
  if ist <> soll_anon then
    raise exception 'profiles: anon liest [%], erwartet ist genau [%] -- erst 20261202120000_profiles_spalten_anon.sql einspielen', ist, soll_anon;
  end if;
  -- 3) Die sieben internen Spalten existieren und sind für authenticated weder lesbar noch schreibbar.
  foreach c in array intern loop
    if has_column_privilege('authenticated', 'public.profiles', c, 'select, insert, update, references') then
      raise exception 'profiles: authenticated hat ein Recht auf die interne Spalte %', c;
    end if;
  end loop;
  -- 4) Schreibrechte von authenticated sind unverändert: update auf genau dieselben Spalten wie vor dem
  --    revoke (festgehalten in Abschnitt 4). Interne Spalten sind durch 3) ausgeschlossen.
  if soll_update is null then
    raise exception 'profiles: Update-Stand vor dem revoke fehlt (xyntal.profiles_update_vorher)';
  end if;
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') into ist
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attnum, 'update');
  if ist <> soll_update then
    raise exception 'profiles: authenticated ändert [%], vor dem revoke waren es [%]', ist, soll_update;
  end if;
  -- 4b) ... und nur Inhaltsspalten, die ein Mitglied selbst pflegt (Teilmenge). Kein update auf is_verified,
  --     status, id, created_at o. Ä. (Selbst-Verifizierung, Freigabe umgehen) -- auch nicht über PUBLIC oder
  --     eine Rolle, in der authenticated Mitglied ist (has_column_privilege zählt beides mit).
  select string_agg(a.attname, ', ' order by a.attname) into ist
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attnum, 'update')
     and a.attname <> all (array['about', 'avatar_path', 'banner_path', 'category', 'headline', 'instagram', 'is_public',
                                 'linkedin', 'name', 'offer', 'phase', 'seek', 'website', 'avatar_item']);
  if ist is not null then
    raise exception 'profiles: authenticated darf Spalten ändern, die keine selbst gepflegten Inhaltsspalten sind: [%] -- Recht vor dem Einspielen zurücknehmen', ist;
  end if;
  if has_table_privilege('authenticated', 'public.profiles', 'insert, delete, truncate, references, trigger')
     or has_any_column_privilege('authenticated', 'public.profiles', 'insert, references') then
    raise exception 'profiles: authenticated hat ein Recht jenseits von select/update (insert/delete/truncate/references/trigger)';
  end if;
  -- 5) Die drei Upload-Policies gibt es (INSERT, nur authenticated), sie fragen get_my_profile()
  --    und nennen die Tabelle profiles nicht mehr.
  select count(*) into n
    from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT' and roles = '{authenticated}'
     and policyname in ('Xyntal eigenes Profilbild hochladen', 'Xyntal eigenes Banner hochladen', 'Xyntal Seitenbild hochladen')
     and with_check ~ '\mget_my_profile\M' and with_check !~ '\mprofiles\M';
  if n <> 3 then
    raise exception 'storage.objects: nur % von 3 Upload-Policies lesen die eigene Zeile über get_my_profile()', n;
  end if;
  -- 6) Keine Policy außerhalb von profiles, die für authenticated gilt, liest noch direkt eine
  --    Spalte, die authenticated nicht lesen darf: Sie scheiterte bei jedem Zugriff mit 42501.
  --    Postgres führt die Abhängigkeit je Spalte (pg_depend) -- auch dann, wenn die Spalte nur über
  --    das Ergebnis von get_my_profile() gelesen wird (p.is_admin). Deshalb zählt eine Policy nur,
  --    wenn ihr Ausdruck die Tabelle profiles selbst nennt. Liest eine Policy BEIDES (Tabelle und
  --    Funktion), bricht die Prüfung vorsichtshalber ab: dann die Policy aufteilen oder ganz auf
  --    die Funktion umstellen.
  select string_agg(distinct format('"%s" auf %s (%s)', pol.polname, pol.polrelid::regclass, a.attname), '; ') into ist
    from pg_depend d
    join pg_policy pol on pol.oid = d.objid
    join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
   where d.classid = 'pg_policy'::regclass and d.refclassid = 'pg_class'::regclass
     and d.refobjid = 'public.profiles'::regclass and d.refobjsubid > 0
     and pol.polrelid <> 'public.profiles'::regclass
     and concat(pg_get_expr(pol.polqual, pol.polrelid), ' ', pg_get_expr(pol.polwithcheck, pol.polrelid)) ~ '\mprofiles\M'
     and (pol.polroles = '{0}' or (select r.oid from pg_roles r where r.rolname = 'authenticated') = any (pol.polroles))
     and not has_column_privilege('authenticated', a.attrelid, a.attnum, 'select');
  if ist is not null then
    raise exception 'Policy liest eine für authenticated gesperrte Spalte von profiles: %', ist;
  end if;
  -- 7) Die beiden Funktionen laufen als security definer mit festem search_path; anon und PUBLIC
  --    dürfen sie nicht ausführen, authenticated schon.
  foreach f in array array['public.get_my_profile()'::regprocedure, 'public.admin_member_flags()'::regprocedure] loop
    if not (select p.prosecdef and coalesce(p.proconfig, '{}') @> array['search_path=""'] from pg_proc p where p.oid = f) then
      raise exception '%: nicht security definer mit leerem search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('public', f, 'execute') then
      raise exception '%: für anon oder PUBLIC ausführbar', f;
    end if;
    if not has_function_privilege('authenticated', f, 'execute') then
      raise exception '%: für authenticated nicht ausführbar', f;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
