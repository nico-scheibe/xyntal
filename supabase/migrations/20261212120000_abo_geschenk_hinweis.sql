-- Geschenktes Abo als Benachrichtigung (Glocke): Vergibt das Team in der Admin-Konsole mit „plan“ Tage in einem
-- Tarif, sieht die Person das sofort auf der Website – auch wenn sie die App nie geöffnet hat.
--
-- NEU: Art 'plan_gift' in public.notifications mit den Spalten plan (Tarifname), days (gutgeschriebene Tage) und
--   ends_at (bis wann der Tarif jetzt läuft). Ohne Verweis auf Nachricht, Kommentar oder Beitrag.
-- NEU: public.service_notify_plan_gift(p_profile uuid, p_plan text, p_days integer, p_ends_at timestamptz).
--   Nur für den Dienstschlüssel (service_role): Der App-Server ruft sie nach POST /admin/users/:id/plan/extend für
--   Konten auf, die mit einem Website-Konto verknüpft sind (users.supabase_id; server/src/supabase/planGiftNotice.ts
--   im App-Repo). Antwort: true, wenn der Hinweis angelegt wurde; false, wenn es zur Kennung kein Profil gibt.
-- NEU: public.notifications steht in der Realtime-Veröffentlichung. Die Glocke (public/notifications.js) hört auf
--   neue eigene Zeilen und zeigt sie ohne Neuladen; RLS („Eigene Hinweise lesen“) gilt auch für Realtime.
--
-- RECHTE: EXECUTE nur für service_role, zusätzlich prüft die Funktion service_caller_ok(). Clients haben weiter kein
--   INSERT-Recht auf notifications.
--
-- Nach 20261209150000_geburtsdatum_aus_app.sql (service_caller_ok). Läuft als Transaktion, darf mehrfach laufen.
-- Test: tests/abo_geschenk_hinweis.sql.
-- Rückgängig: drop function public.service_notify_plan_gift(uuid, text, integer, timestamptz);
--   delete from public.notifications where kind = 'plan_gift'; danach die beiden Prüfregeln ohne 'plan_gift' neu
--   anlegen und die Spalten plan, days, ends_at entfernen.
begin;

do $$ begin
  if to_regclass('public.notifications') is null
     or to_regprocedure('public.service_caller_ok()') is null then
    raise exception 'Voraussetzungen fehlen: erst die Migrationen bis 20261209150000_geburtsdatum_aus_app.sql einspielen, dann diese Datei.';
  end if;
end $$;

alter table public.notifications
  add column if not exists plan text,
  add column if not exists days integer,
  add column if not exists ends_at timestamptz;

-- Prüfregeln für die Art erweitern (wie in 20261028190000_approved_notification.sql: alte Regeln ersetzen)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.notifications'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%kind%' loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('message', 'comment', 'approved', 'plan_gift'));
alter table public.notifications add constraint notifications_refs_check
  check ((kind = 'message' and message_id is not null and comment_id is null and post_id is null)
      or (kind = 'comment' and message_id is null and comment_id is not null and post_id is not null)
      or (kind = 'approved' and message_id is null and comment_id is null and post_id is null)
      or (kind = 'plan_gift' and message_id is null and comment_id is null and post_id is null
          and plan is not null and days is not null and days > 0));

create or replace function public.service_notify_plan_gift(p_profile uuid, p_plan text, p_days integer, p_ends_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then
    raise exception 'Nur für den Dienstschlüssel.' using errcode = '42501';
  end if;
  if p_profile is null or coalesce(btrim(p_plan), '') = '' or length(btrim(p_plan)) > 40
     or p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'Erwartet werden Profil, Tarifname und 1 bis 3650 Tage.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_profile) then
    return false;
  end if;
  insert into public.notifications (recipient_id, kind, plan, days, ends_at)
  values (p_profile, 'plan_gift', btrim(p_plan), p_days, p_ends_at);
  return true;
end;
$$;
revoke execute on function public.service_notify_plan_gift(uuid, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.service_notify_plan_gift(uuid, text, integer, timestamptz) to service_role;

-- Live in der Glocke: neue Zeilen über Realtime. Ohne die Veröffentlichung (lokale Testdatenbank) bleibt es beim
-- Abruf alle 30 Sekunden.
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

notify pgrst, 'reload schema';
commit;
