-- Website-Adminbereich nur mit 2FA.
--
-- Bisher galt is_admin() für jedes Konto mit profiles.is_admin, das nicht gesperrt ist und mfa_ok() erfüllt. mfa_ok()
-- ist aber auch für Konten OHNE 2FA wahr (dort gibt es nichts zu bestätigen). Ab hier braucht ein Admin zusätzlich einen
-- bestätigten 2FA-Faktor (auth.mfa_factors, status 'verified'). Ohne Faktor ist is_admin() false: keine Admin-Funktion,
-- keine Admin-Policy, kein Adminbereich. Das Flag profiles.is_admin bleibt stehen; sobald 2FA eingerichtet und die
-- Sitzung bestätigt ist (Code oder gemerktes Gerät, 20261205120000_geraet_merken.sql), gelten die Rechte wieder.
--
-- Grundlage: is_admin() aus 20261118250000_is_admin_sperre.sql (gesperrt = kein Admin, dazu mfa_ok()).
-- Darf mehrfach laufen.

begin;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin and not public.ban_active(banned, banned_until) from public.profiles where id = auth.uid()), false)
     and exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
     and public.mfa_ok();
$$;
grant execute on function public.is_admin() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
