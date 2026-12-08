-- Geliehene Identität für den App-Server zählt als 2FA-bestätigt (aal2).
--
-- Problem: as_member_claims() (20261230120000_mcp_karte_links.sql) setzte nur {sub, role}. Ohne 'aal' im
-- Token nimmt mfa_ok() 'aal1' an; bei Mitgliedern mit bestätigter 2FA lehnten save_my_page_draft,
-- save_my_page, save_my_links usw. dann mit „Bitte bestätige zuerst deinen 2FA-Code.“ ab – Claude-Connector,
-- Xyntal KI und Baukasten der App konnten für diese Mitglieder nichts speichern.
--
-- Warum aal2 hier richtig ist: as_member_claims ist für niemanden aufrufbar (execute entzogen) und wird nur aus
-- den service_member_*-Funktionen aufgerufen, die zuerst service_caller_ok() prüfen (nur Service-Role-Schlüssel).
-- Der App-Server handelt nur für Mitglieder, die er selbst angemeldet hat, und seine Anmeldungen (App-Login und
-- Connector-OAuth über websiteSignIn) verlangen die 2FA bereits. Aufrufer (Stand dieser Migration):
--   service_member_links, service_member_save_links, service_member_card_stats (20261230120000_mcp_karte_links.sql),
--   service_member_page_state, service_member_save_page, service_member_save_page_draft (20261231130000_app_seite_baukasten.sql).
-- Wer as_member_claims künftig aufruft, muss ebenso nur mit service_caller_ok() erreichbar sein.
--
-- Gegenüber 20261230120000 geändert: nur 'aal','aal2' in den Claims. Signatur, Attribute, Wiederherstellen und
-- Rechte unverändert. Darf mehrfach laufen.
-- Rückweg: 20261230120000_mcp_karte_links.sql erneut ausführen (Fassung ohne aal).
-- Test: tests/service_claims_aal2.sql
begin;

-- In public, weil das Schema private in Produktion supabase_admin gehört (kein create für postgres).
-- Für niemanden aufrufbar (execute entzogen), nur aus den service_member_*-Funktionen.
-- Setzt die Identität für den laufenden Aufruf; gibt die vorherigen Werte zurück (zum Wiederherstellen).
create or replace function public.as_member_claims(p_uid uuid, p_restore text default null)
returns text language plpgsql volatile set search_path = '' as $$
declare v_before text := coalesce(current_setting('request.jwt.claims', true), '') || chr(31) || coalesce(current_setting('request.jwt.claim.sub', true), '')
                           || chr(31) || coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if p_restore is not null then
    perform set_config('request.jwt.claims', split_part(p_restore, chr(31), 1), true);
    perform set_config('request.jwt.claim.sub', split_part(p_restore, chr(31), 2), true);
    perform set_config('request.jwt.claim.role', split_part(p_restore, chr(31), 3), true);
    return null;
  end if;
  -- aal2: Der App-Server hat die 2FA bei der Anmeldung des Mitglieds schon verlangt (siehe Kopf).
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  return v_before;
end;
$$;
revoke execute on function public.as_member_claims(uuid, text) from public, anon, authenticated, service_role;

commit;
