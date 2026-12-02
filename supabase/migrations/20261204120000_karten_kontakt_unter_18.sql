-- Karten von unter 18-Jährigen: Stadt und Social-Links nur noch für angemeldete Mitglieder.
--
-- Vorher lieferten get_member_cards() und get_public_card() (beide security definer, für anon
-- freigegeben) jedem Besucher ohne Login Stadt, Website-Link der Karte sowie LinkedIn,
-- Instagram und Website aus dem Profil, auch bei 16- und 17-Jährigen.
--
-- Was sich ändert (nur ohne Login und nur bei hinterlegtem Geburtsdatum unter 18):
--   get_member_cards()   city und link kommen als null.
--   get_public_card()    city und link kommen als null, profile.linkedin, profile.instagram und
--                        profile.website als ''.
-- Angemeldete Mitglieder sehen alles wie bisher. Alle übrigen Kartenfelder bleiben öffentlich.
-- Konten ohne Geburtsdatum (Altkonten vor age_check_start()) gelten wie bei age_ok() nicht als
-- minderjährig, ihre Felder bleiben sichtbar.
-- Die Link-Liste der Karte (profile_links) ist bewusst NICHT betroffen: Sie ist die Linkseite
-- selbst, die das Mitglied ausdrücklich öffentlich anlegt.
--
-- Grundlage: get_member_cards() aus 20261127170000_ohne_freischaltung_alle_karten.sql,
-- get_public_card() aus 20261108210000_page_pro.sql. Sonst unverändert übernommen.
-- Darf mehrfach laufen.
--
-- Rückgängig: die beiden Funktionen aus den genannten Grundlage-Dateien erneut einspielen.

begin;

-- true: Besucher ist nicht angemeldet UND das Konto hat ein Geburtsdatum, das unter 18 ergibt.
-- Nur intern: Für anon/authenticated aufrufbar wäre es ein Orakel über das Alter jedes Kontos.
create or replace function public.card_contact_hidden(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is null
     and exists (select 1 from public.member_birthdates b
                  where b.id = p_id and b.birthdate > (current_date - interval '18 years')::date);
$$;
revoke execute on function public.card_contact_hidden(uuid) from public, anon, authenticated;

create or replace function public.get_member_cards()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', c.user_id, 'handle', c.handle, 'name', c.name, 'role', c.role, 'level', c.level,
      'skills', to_jsonb(c.skills), 'hours', c.hours, 'mode', c.mode,
      'city', case when h.hidden then null else c.city end,
      'looking', c.looking, 'pitch', c.pitch,
      'link', case when h.hidden then null else c.link end,
      'design', coalesce(c.design, '{}'::jsonb),
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'avatar_path', case when p.avatar_path ~ '\.jpg$' or p.is_premium then nullif(p.avatar_path, '') end
    ) order by c.created_at desc), '[]'::jsonb)
  from public.waitlist_cards c
  join public.profiles p on p.id = c.user_id
  cross join lateral (select public.card_contact_hidden(c.user_id) as hidden) h
  where p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(c.user_id);
$$;
revoke execute on function public.get_member_cards() from public;
grant execute on function public.get_member_cards() to anon, authenticated;

create or replace function public.get_public_card(p_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.id is null then null
    when not c.is_public or public.ban_active(p.banned, p.banned_until) then jsonb_build_object('handle', c.handle, 'reserved', true)
    else jsonb_build_object(
      'handle', c.handle, 'name', c.name, 'role', c.role, 'level', c.level, 'skills', to_jsonb(c.skills),
      'hours', c.hours, 'mode', c.mode,
      'city', case when h.hidden then null else c.city end,
      'looking', c.looking, 'pitch', c.pitch,
      'link', case when h.hidden then null else c.link end,
      'lang', c.lang, 'design', coalesce(c.design, '{}'::jsonb),
      'page', c.page,
      'views', c.page_views,
      'user_id', case when auth.uid() is not null then c.user_id end,
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'url', l.url, 'icon', l.icon)
                                          order by l.position, l.created_at)
                         from public.profile_links l where l.user_id = c.user_id and l.active), '[]'::jsonb),
      'profile', case when p.id is null then null else jsonb_build_object(
        'headline', p.headline, 'about', p.about, 'offer', p.offer, 'seek', p.seek,
        'linkedin', case when h.hidden then '' else p.linkedin end,
        'instagram', case when h.hidden then '' else p.instagram end,
        'website', case when h.hidden then '' else p.website end,
        'avatar_path', case when p.avatar_path ~ '\.jpg$' or p.is_premium then nullif(p.avatar_path, '') end) end)
  end
  from (select 1) one
  left join public.waitlist_cards c on c.handle = lower(trim(p_handle))
  left join public.profiles p on p.id = c.user_id
  cross join lateral (select public.card_contact_hidden(c.user_id) as hidden) h
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$';
$$;
revoke execute on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
