-- Profilseite xyntal.com/name: versteckte Baukasten-Abschnitte gehen nicht mehr an Besucher.
--
-- Bisher lieferte get_public_card() die gespeicherte Seite (waitlist_cards.page) unverändert an jeden,
-- auch an anon. Abschnitte einer Baukasten-Seite ({ v: 2, theme, css, sections }) mit "hidden": true hat
-- erst der Browser ausgeblendet (public/profile-kit.js); über die RPC waren sie trotzdem lesbar.
-- • 'page': Der Besitzer (auth.uid() = waitlist_cards.user_id) bekommt die Seite unverändert, er braucht
--   die versteckten Abschnitte zum Bearbeiten. Alle anderen bekommen bei einer Baukasten-Seite (v = 2,
--   sections ist ein Array) nur die Abschnitte, deren hidden nicht true ist, in der gespeicherten
--   Reihenfolge (leeres Array, wenn alle versteckt sind). Freie Seiten (Version 1) und null bleiben unverändert.
-- • 'views': Der Besitzer bekommt die Zahl immer. Alle anderen nur, wenn die an sie ausgelieferte (schon
--   gefilterte) Seite irgendwo ein Element vom Typ 'counter' enthält – das Element „Aufrufe“ der freien
--   Seite (public/page-canvas.js), das die Zahl bewusst Besuchern zeigt. Gesucht wird rekursiv, also auch
--   in einer Freien Fläche einer Baukasten-Seite (sections[].props.page.items[]). Ein counter nur in einem
--   versteckten Abschnitt zählt nicht. Sonst null (u.js verspricht „Nur du siehst diese Zahl“).
--
-- Grundlage: get_public_card() aus 20261227120000_links_zeitplan_statistik.sql, sonst 1:1 übernommen.
-- Nach 20261227120000_links_zeitplan_statistik.sql ausführen (Zeitstempel 20261231130000: der nächste freie nach
-- 20261231120000_gestaltungspaket_admin_freischaltung.sql; keine Migration dazwischen ändert get_public_card).
-- Darf mehrfach laufen.
-- Test: tests/versteckte_abschnitte.sql
begin;

create or replace function public.get_public_card(p_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.id is null then null
    when not c.is_public or public.ban_active(p.banned, p.banned_until) then jsonb_build_object('handle', c.handle, 'reserved', true)
    else jsonb_build_object(
      'handle', c.handle, 'name', c.name, 'role', c.role, 'level', c.level, 'skills', to_jsonb(c.skills),
      'hours', c.hours, 'mode', c.mode,
      'city', case when h.hidden then '' else c.city end,
      'looking', c.looking, 'pitch', c.pitch,
      'link', case when h.hidden then '' else c.link end,
      'lang', c.lang, 'design', coalesce(c.design, '{}'::jsonb),
      -- Versteckte Abschnitte sieht nur der Besitzer (gefilterte Seite: pg.page)
      'page', pg.page,
      -- Aufrufe: Besitzer immer, sonst nur, wenn die ausgelieferte Seite ein Element „Aufrufe“ (counter) hat
      'views', case when pg.own or jsonb_path_exists(pg.page, 'strict $.**.type ? (@ == "counter")') then c.page_views end,
      'user_id', case when auth.uid() is not null then c.user_id end,
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      -- über to_jsonb: läuft auch, wo die Spalte is_creator (20261209130000_creator_abzeichen.sql) noch fehlt
      'is_creator', coalesce((to_jsonb(p)->>'is_creator')::boolean, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'url', l.url, 'icon', l.icon)
                                          order by l.position, l.created_at)
                         from public.profile_links l
                         where l.user_id = c.user_id and l.active and public.link_window_open(l.visible_from, l.visible_until)), '[]'::jsonb),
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
  cross join lateral (select auth.uid() = c.user_id as own) o
  cross join lateral (select coalesce(o.own, false) as own, case
      when o.own then c.page
      when jsonb_typeof(c.page->'sections') = 'array' and c.page->>'v' = '2' then
        jsonb_set(c.page, '{sections}', coalesce((select jsonb_agg(s.value order by s.ord)
                                                   from jsonb_array_elements(c.page->'sections') with ordinality s(value, ord)
                                                   where (s.value->'hidden') is distinct from 'true'::jsonb), '[]'::jsonb))
      else c.page end as page) pg
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$';
$$;
revoke execute on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

commit;
