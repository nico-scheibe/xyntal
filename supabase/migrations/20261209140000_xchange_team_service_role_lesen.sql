-- Xchange-Team: der App-Server (service_role) darf von den Bewerbungen nur user_id, role und status lesen.
-- Nach 20261209130000_creator_abzeichen.sql ausführen; darf mehrfach laufen.
--
-- Warum: Der Sync im App-Server vergibt den Tarif „Creator“ an angenommene Creator-Bewerbungen und fragt
--   GET /rest/v1/xchange_team_applications?role=eq.creator&status=eq.angenommen&select=user_id
-- mit service_role ab. 20261206130000_xchange_team_discord.sql nimmt service_role aber alle Rechte auf die
-- Tabelle (revoke all … service_role) – die Abfrage scheitert mit 42501, Creator würde nie vergeben.
--
-- Was sich ändert: NUR select auf die drei Spalten user_id, role, status für service_role. E-Mail, Name,
-- Alter, Discord-Kennung/-Name, Motivation usw. bleiben für service_role gesperrt; anon und authenticated
-- bleiben unverändert. service_role umgeht den Zeilenschutz (RLS) ohnehin, es braucht keine Policy.
--
-- NICHT ZURÜCKSETZEN: 20261206130000_xchange_team_discord.sql nimmt service_role beim erneuten Einspielen
-- wieder alle Rechte. Nach jedem erneuten Einspielen von 20261206130000 diese Datei erneut ausführen.
begin;

grant select (user_id, role, status) on public.xchange_team_applications to service_role;

-- Selbstprüfung: service_role liest genau diese drei Spalten und schreibt nichts.
do $$
declare
  soll constant text := 'role, status, user_id';
  ist text;
begin
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') into ist
    from pg_attribute a
   where a.attrelid = 'public.xchange_team_applications'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('service_role', a.attrelid, a.attnum, 'select');
  if ist <> soll then
    raise exception 'xchange_team_applications: service_role liest [%], erwartet ist genau [%]', ist, soll;
  end if;
  if has_table_privilege('service_role', 'public.xchange_team_applications', 'insert, update, delete, truncate')
     or has_any_column_privilege('service_role', 'public.xchange_team_applications', 'insert, update') then
    raise exception 'xchange_team_applications: service_role hat ein Schreibrecht';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
