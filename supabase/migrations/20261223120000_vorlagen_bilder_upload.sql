-- Upload von Vorlagenbildern reparieren (06.12.2026): Die Regel aus 20261221120000 rief private.member_active auf.
-- Storage prüft Regeln mit der Rolle des Mitglieds, die das Schema private nicht nutzen darf ⇒ „database schema is
-- invalid“. Jetzt wie bei den anderen Uploads über public.get_my_profile() (gesperrte Konten nicht).
-- Außerdem zählte die Regel die eigenen Bilder mit einer Abfrage auf storage.objects selbst; das löst in Postgres
-- „infinite recursion detected in policy“ aus (Storage meldet das ebenfalls als „schema invalid“). Gezählt wird
-- jetzt in public.my_card_template_image_count() (security definer, nur eigene Bilder).
-- Mehrfach ausführbar.
begin;
create or replace function public.my_card_template_image_count()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from storage.objects o
   where o.bucket_id = 'vorlagen-bilder' and split_part(o.name, '/', 1) = (select auth.uid())::text
$$;
revoke execute on function public.my_card_template_image_count() from public, anon;
grant execute on function public.my_card_template_image_count() to authenticated;

drop policy if exists "Xyntal Vorlagenbild hochladen" on storage.objects;
create policy "Xyntal Vorlagenbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'vorlagen-bilder'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.webp$')
  and exists (select 1 from public.get_my_profile() p where not public.ban_active(p.banned, p.banned_until))
  and public.my_card_template_image_count() < 30
);
commit;
