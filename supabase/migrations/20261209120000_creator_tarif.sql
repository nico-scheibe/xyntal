-- Tarif „Creator“: für das Xchange-Creator-Team, nicht käuflich, Umfang wie Ultra.
-- Nach 20261208120000_ohne_freischaltung.sql ausführen.
--
-- • Die App schreibt ihn wie jeden Tarif per Sync in profiles.plan (dazu is_premium = true);
--   ein Admin kann ihn über die Konsole (plan … Creator) vergeben.
-- • Die Grenzen je Tarif bekommen Creator in der Ultra-Zeile. Sonst bleiben die Definitionen
--   wortgleich wie in 20261107170000_avatar_video.sql (avatar_video_limit_bytes,
--   avatar_animated_limit_bytes) und 20261108090000_link_limits_by_plan.sql (link_limit).
--   banner_video_limit_bytes ruft seit 20261107190000_banner_limits_table.sql nur
--   avatar_video_limit_bytes auf und gilt damit automatisch.
-- • Weihnachtsgeschenke (xmas_gift_state) zählen jeden Tarif außer Free/Start als bezahlt –
--   Creator also auch, dort ist nichts zu ändern.
-- • Dieselben Tabellen stehen in public/avatars.js, public/banners.js und public/link-editor.js.
begin;

create or replace function public.avatar_video_limit_bytes(p_plan text, p_admin boolean)
returns bigint language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_admin, false) then null
    when p_plan in ('Plus', 'Forge', 'Pulse') then 10 * 1024 * 1024::bigint
    when p_plan in ('Pro', 'Crew', 'Nexus') then 25 * 1024 * 1024::bigint
    when p_plan in ('Ultra', 'Foundry', 'Ascend', 'Creator') then 60 * 1024 * 1024::bigint
    when p_plan in ('Enterprise', 'Enterprise+', 'Works', 'Works Custom') then 150 * 1024 * 1024::bigint
    else 0::bigint
  end;
$$;

create or replace function public.avatar_animated_limit_bytes(p_plan text, p_admin boolean)
returns bigint language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_admin, false) then null
    when p_plan in ('Plus', 'Forge', 'Pulse') then 4 * 1024 * 1024::bigint
    when p_plan in ('Pro', 'Crew', 'Nexus') then 8 * 1024 * 1024::bigint
    when p_plan in ('Ultra', 'Foundry', 'Ascend', 'Creator') then 16 * 1024 * 1024::bigint
    when p_plan in ('Enterprise', 'Enterprise+', 'Works', 'Works Custom') then 32 * 1024 * 1024::bigint
    else 4 * 1024 * 1024::bigint
  end;
$$;

create or replace function public.link_limit(p_user uuid)
returns int language sql stable security definer set search_path = '' as $$
  select greatest(
    case
      when coalesce(p.is_admin, false) then 1000
      when p.plan in ('Enterprise', 'Enterprise+', 'Works', 'Works Custom') then 250
      when p.plan in ('Ultra', 'Foundry', 'Ascend', 'Creator') then 100
      when p.plan in ('Pro', 'Crew', 'Nexus') then 50
      when p.plan in ('Plus', 'Forge', 'Pulse') then 25
      when coalesce(p.is_premium, false) then 25
      else 5
    end,
    (select count(*)::int from public.profile_links l where l.user_id = p_user)
  )
  from public.profiles p where p.id = p_user;
$$;
revoke execute on function public.link_limit(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
