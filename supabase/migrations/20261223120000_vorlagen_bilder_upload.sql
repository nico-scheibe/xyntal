-- Upload von Vorlagenbildern reparieren (06.12.2026): Die Regel aus 20261221120000 rief private.member_active auf.
-- Storage prüft Regeln mit der Rolle des Mitglieds, die das Schema private nicht nutzen darf ⇒ „database schema is
-- invalid“. Jetzt wie bei den anderen Uploads über public.get_my_profile() (gesperrte Konten nicht).
-- Mehrfach ausführbar.
begin;
drop policy if exists "Xyntal Vorlagenbild hochladen" on storage.objects;
create policy "Xyntal Vorlagenbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'vorlagen-bilder'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.webp$')
  and exists (select 1 from public.get_my_profile() p where not public.ban_active(p.banned, p.banned_until))
  and (select count(*) from storage.objects o where o.bucket_id = 'vorlagen-bilder' and (storage.foldername(o.name))[1] = (select auth.uid())::text) < 30
);
commit;
