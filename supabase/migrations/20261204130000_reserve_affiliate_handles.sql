-- xyntal.de/empfehlen ist jetzt eine Seite der Website (Empfehlungsprogramm). Ein Wunsch-Link "empfehlen" wäre nie
-- erreichbar; "refer" wird für die englische Bezeichnung gleich mit gesperrt. Der Trigger sperrt beide für neue und
-- geänderte Links (bestehende Karten bleiben unverändert). Vorher prüfen, ob jemand einen der Namen schon hat:
--   select handle, user_id, name from public.waitlist_cards where handle in ('empfehlen', 'refer');
-- Liste wie in 20261108110000_custom_page.sql, ergänzt um 'empfehlen' und 'refer'.
-- Nach 20261204120000_invite_limit_monthly.sql; Läuft als Transaktion.
begin;

create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
begin
  if NEW.handle is not null and NEW.handle = any (array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer']) then
    raise exception 'Dieser Link gehört zu einer Seite von Xyntal. Bitte wähle einen anderen.' using errcode = '23514';
  end if;
  return NEW;
end;
$$;
revoke all on function public.reject_page_handles() from public;

commit;
