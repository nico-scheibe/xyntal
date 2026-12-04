-- Bewerbungen fürs Xchange-Team nur noch über die Edge Function xchange-team-apply (Cloudflare Turnstile).
-- Bisher durften anon und authenticated public.apply_for_xchange_team(...) direkt über die Schnittstelle
-- aufrufen (Migration 20261202130000) – ein Skript konnte das Formular also umgehen. Jetzt darf nur noch
-- service_role die Funktion ausführen; die Edge Function supabase/functions/xchange-team-apply prüft erst das
-- Turnstile-Token und ruft sie dann mit dem Dienstschlüssel auf.
--
-- REIHENFOLGE BEIM EINSPIELEN (sonst geht das Formular zwischendurch nicht):
--   1. Edge Function xchange-team-apply auf dem Server einrichten und testen (hosting/hetzner/README.md).
--   2. Website veröffentlichen (public/xchange.js schickt die Bewerbung an die Edge Function).
--   3. Erst dann diese Migration im Supabase SQL Editor ausführen.
--
-- RECHTE DANACH:
--   public, anon, authenticated: kein EXECUTE. service_role: EXECUTE (nur diese eine Funktion; auf die Tabelle
--   public.xchange_team_applications hat service_role weiter kein Tabellenrecht – die Funktion läuft als
--   SECURITY DEFINER mit den Rechten ihres Eigentümers).
--
-- ACHTUNG: Die Migration 20261202130000 gibt beim erneuten Ausführen anon und authenticated das Recht zurück.
--   Wer sie noch einmal ausführt, führt danach auch diese hier noch einmal aus.
--
-- Läuft als Transaktion und lässt sich wiederholen. Prüfung: tests/xchange_team.sql (Abschnitt h).
-- Zurück: grant execute ... to anon, authenticated; revoke execute ... from service_role;
begin;

revoke execute on function public.apply_for_xchange_team(text, text, text, text, text, text, text, text, text, text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.apply_for_xchange_team(text, text, text, text, text, text, text, text, text, text, boolean, text, text) to service_role;

-- Die Schnittstelle (PostgREST) soll die geänderten Rechte sofort kennen
notify pgrst, 'reload schema';

commit;
