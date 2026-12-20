-- Terminbuchung (Dez 2026): xyntal.com/termin/… (Termin buchen, bestätigen, verwalten), /termine (Zeiten einstellen)
-- und /dienstleistungen (alle Leistungen für Firmen mit Erstgespräch). Ein Wunsch-Link mit diesen Namen wäre nicht
-- erreichbar, darum gesperrt. Vorher prüfen:
--   select handle from public.waitlist_cards where handle in ('termin', 'termine', 'dienstleistungen');
-- Funktion wie in 20270108120000_design_pakete_entwurf.sql, v_pages um die drei Namen ergänzt.
begin;

create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_pages constant text[] := array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen', 'claude-verbinden', 'abzeichen', 'vorlagen', 'templates',
      'entwickler', 'designer', 'gruender', 'blog', 'store', 'shop',
      'termin', 'termine', 'dienstleistungen'];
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

notify pgrst, 'reload schema';

commit;
