-- Geburtsdatum für die App: Wer sein Geburtsdatum auf der Website eingetragen hat, soll vom App-Server nicht noch
-- einmal danach gefragt werden. Bisher kannte der App-Server das Datum der Website nicht. Folge: Ein Konto, das es
-- nur auf der Website gab (z. B. nach „plan“ in der Admin-Konsole, die dafür ein App-Konto ohne Datum anlegt),
-- bekam unter Profil > Rechnungen und auf /tarif „Für Matching brauchen wir einmal dein Geburtsdatum“, obwohl es
-- längst eingetragen war.
--
-- NEU: public.service_member_birthdate(p_profile uuid) returns date. Nur für den Dienstschlüssel (service_role): das
--   Datum genau EINES Profils, sonst null. Der App-Server ruft sie nur, wenn eine Anmeldung mit dem Website-Konto ein
--   Geburtsdatum braucht und keins mitgeschickt wurde (server/src/supabase/websiteBirthdate.ts im App-Repo), und
--   prüft das Datum danach wie ein eingegebenes (Mindestalter 16, Alterssperre).
--   Die Tabelle member_birthdates bleibt für service_role gesperrt (20261118180000_altersgrenze_sperrliste.sql): kein
--   Lesen der ganzen Tabelle, nur dieser eine Wert je Aufruf. Die Gegenrichtung gibt es schon
--   (service_set_birthdates, 20261209150000_geburtsdatum_aus_app.sql).
--
-- RECHTE: EXECUTE nur für service_role; public, anon und authenticated ausdrücklich entzogen. Zusätzlich prüft die
--   Funktion service_caller_ok(). Mitglieder lesen ihr Datum weiterhin nicht aus.
--
-- Nach 20261209150000_geburtsdatum_aus_app.sql. Läuft als Transaktion, darf mehrfach laufen.
-- Rückgängig: drop function public.service_member_birthdate(uuid);
begin;

do $$ begin
  if to_regclass('public.member_birthdates') is null
     or to_regprocedure('public.service_caller_ok()') is null then
    raise exception 'Voraussetzungen fehlen: erst die Migrationen bis 20261209150000_geburtsdatum_aus_app.sql einspielen, dann diese Datei.';
  end if;
end $$;

create or replace function public.service_member_birthdate(p_profile uuid)
returns date language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then
    raise exception 'Nur für den Dienstschlüssel.' using errcode = '42501';
  end if;
  return (select b.birthdate from public.member_birthdates b where b.id = p_profile);
end;
$$;
revoke execute on function public.service_member_birthdate(uuid) from public, anon, authenticated;
grant execute on function public.service_member_birthdate(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
