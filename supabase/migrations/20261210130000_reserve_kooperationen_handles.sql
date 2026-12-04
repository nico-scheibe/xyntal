-- xyntal.de/kooperationen ist jetzt eine Seite der Website, xyntal.de/partner leitet dorthin weiter. Wunsch-Links
-- "kooperationen" und "partner" wären nie erreichbar. Der Trigger sperrt beide für neue und geänderte Links
-- (bestehende Karten bleiben unverändert). Vorher prüfen, ob jemand einen der Namen schon hat:
--   select handle, user_id, name from public.waitlist_cards where handle in ('partner', 'kooperationen');
-- Liste wie in 20261204130000_reserve_affiliate_handles.sql, ergänzt um 'partner' und 'kooperationen'.
-- Nach 20261210120000_karten_effekte.sql; Läuft als Transaktion.
begin;

create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
begin
  if NEW.handle is not null and NEW.handle = any (array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen']) then
    raise exception 'Dieser Link gehört zu einer Seite von Xyntal. Bitte wähle einen anderen.' using errcode = '23514';
  end if;
  return NEW;
end;
$$;
revoke all on function public.reject_page_handles() from public;

commit;
