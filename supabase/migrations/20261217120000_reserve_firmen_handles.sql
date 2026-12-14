-- xyntal.com/sites, /automate, /build und /studio sind jetzt Seiten der Website (Dachmarke „Xyntal für Firmen“).
-- Ein Wunsch-Link mit einem dieser Namen wäre nie erreichbar.
-- Vorher prüfen, ob jemand einen der Namen schon hat:
--   select handle, user_id, name from public.waitlist_cards where handle in ('sites', 'automate', 'build', 'studio');
-- Funktion wie in 20261216120000_reserve_claude_verbinden_handle.sql, v_pages um die vier Namen ergänzt.
-- Läuft als Transaktion.
begin;

create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_pages constant text[] := array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen', 'claude-verbinden', 'sites', 'automate', 'build', 'studio'];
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

commit;
