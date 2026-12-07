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
-- • Baukasten-Erkennung über die Zahl v statt über den Text: Bisher galt nur p_page->>'v' = '2' als Baukasten.
--   Eine Seite mit "v": 2.0 (Text '2.0') ging deshalb an page_check_v1, die unbekannte Schlüssel auf oberster
--   Ebene nicht prüft – sections, theme und css wurden ungeprüft gespeichert (eigenes CSS ohne Plus, Grenzen der
--   Abschnitte umgangen), der Browser zeichnete sie trotzdem als Baukasten (2.0 === 2), und get_public_card
--   filterte die versteckten Abschnitte nicht. Neu in page_check():
--     – Baukasten ist jsonb_typeof(v) = 'number' und v = 2 (also auch 2.0); er läuft durch die volle Prüfung.
--     – v vorhanden, aber nicht die Zahl 1 oder 2 (z. B. "2" als Text, null, 3) → 'invalid page' (22023).
--     – keine Baukasten-Seite, aber einer der Schlüssel sections, theme, css → 'invalid page' (22023).
--     – Seiten ohne v (alte freie Seiten) und "v": 1 gehen wie bisher an page_check_v1.
--     – Freie Fläche (canvas) im Baukasten: v nur fehlend oder Zahl 1, keine Baukasten-Schlüssel.
--   get_public_card erkennt den Baukasten genauso. Auf Produktion gab es beim Schreiben keine gespeicherte
--   Seite und keinen Entwurf mit anderem v als Zahl 1/2 und keine Nicht-Baukasten-Seite mit diesen Schlüsseln.
--
-- Grundlage: get_public_card() aus 20261227120000_links_zeitplan_statistik.sql und page_check() aus
-- 20261226120000_profil_baukasten.sql, sonst 1:1 übernommen.
-- Nach 20261227120000_links_zeitplan_statistik.sql ausführen (Zeitstempel 20261231130000: der nächste freie nach
-- 20261231120000_gestaltungspaket_admin_freischaltung.sql; keine Migration dazwischen ändert get_public_card).
-- Darf mehrfach laufen.
-- Test: tests/versteckte_abschnitte.sql
begin;

-- ---------- Prüfung beim Speichern: Baukasten an der Zahl v erkennen ----------
-- Grundlage: page_check() aus 20261226120000_profil_baukasten.sql (gleich mit Produktion). Neu nur die Erkennung
-- am Anfang und die Prüfung der Freien Fläche (canvas); sonst 1:1.
create or replace function public.page_check(p_page jsonb, p_uid uuid, p_template boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_theme jsonb;
  v_sec jsonb;
  v_props jsonb;
  v_item jsonb;
  v_key text;
  v_type text;
  v_paid boolean;
  v_canvas int := 0;
  v_code int := 0;
  v_ids text[] := '{}';
  v_txt text;
  v_reason text;
  v_src text;
begin
  if jsonb_typeof(p_page) <> 'object' then raise exception 'page must be an object' using errcode = '22023'; end if;
  -- v fehlt (alte freie Seite), Zahl 1 (freie Seite) oder Zahl 2 (Baukasten, auch 2.0); alles andere ist ungültig
  -- Zahl nur über case lesen: ein Text in v darf nicht in den numeric-Cast laufen
  if p_page ? 'v' and coalesce(case when jsonb_typeof(p_page->'v') = 'number' then (p_page->'v')::numeric end not in (1, 2), true) then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  if coalesce(case when jsonb_typeof(p_page->'v') = 'number' then (p_page->'v')::numeric end <> 2, true) then
    -- Schlüssel des Baukastens gibt es nur im Baukasten (page_check_v1 prüft unbekannte Schlüssel nicht)
    if p_page ?| array['sections', 'theme', 'css'] then raise exception 'invalid page' using errcode = '22023'; end if;
    perform public.page_check_v1(p_page, p_uid, p_template);
    return;
  end if;
  -- Vorlagen-Galerie teilt nur freie Seiten
  if p_template then raise exception 'template must be a free page' using errcode = '22023'; end if;
  if octet_length(p_page::text) > 60000 then raise exception 'page too large' using errcode = '54000'; end if;
  if exists (select 1 from jsonb_object_keys(p_page) k where k not in ('v', 'theme', 'sections', 'css')) then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  v_paid := coalesce((select coalesce(p.is_premium, false) or coalesce(p.is_admin, false) from public.profiles p where p.id = p_uid), false);

  -- Theme: Voreinstellung und Werte aus festen Listen (wie THEMES, FONTS … in profile-kit.js), Farben als #rrggbb
  v_theme := coalesce(p_page->'theme', '{}'::jsonb);
  if jsonb_typeof(v_theme) <> 'object' then raise exception 'invalid theme' using errcode = '22023'; end if;
  for v_key in select jsonb_object_keys(v_theme) loop
    if v_key in ('bg', 'surface', 'text', 'accent', 'accent2') then
      if coalesce(v_theme->>v_key, '') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid theme' using errcode = '22023'; end if;
    elsif v_key in ('preset', 'font', 'radius', 'density', 'width', 'motion') then
      if coalesce(v_theme->>v_key, '') !~ '^[a-z]{1,16}$' then raise exception 'invalid theme' using errcode = '22023'; end if;
    else
      raise exception 'invalid theme' using errcode = '22023';
    end if;
  end loop;

  -- Eigenes CSS
  if coalesce(p_page->>'css', '') <> '' then
    if jsonb_typeof(p_page->'css') <> 'string' or char_length(p_page->>'css') > 12000 then
      raise exception 'invalid css' using errcode = '22023';
    end if;
    if not v_paid then raise exception 'custom css needs plus' using errcode = '42501'; end if;
    if (p_page->>'css') ~* '(@import|@font-face|@namespace|url[[:space:]]*\(|image-set|expression[[:space:]]*\(|javascript:|-moz-binding|behavior[[:space:]]*:|</)' then
      raise exception 'invalid css' using errcode = '22023';
    end if;
  end if;

  -- Abschnitte
  if jsonb_typeof(p_page->'sections') <> 'array' or jsonb_array_length(p_page->'sections') > 40 then
    raise exception 'invalid section list' using errcode = '22023';
  end if;
  for v_sec in select * from jsonb_array_elements(p_page->'sections') loop
    if jsonb_typeof(v_sec) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
    v_type := coalesce(v_sec->>'type', '');
    if v_type not in ('hero', 'about', 'duo', 'skills', 'links', 'text', 'showcase', 'timeline', 'stats', 'faq', 'cta', 'embed', 'spacer', 'canvas', 'code') then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_object_keys(v_sec) k where k not in ('id', 'type', 'variant', 'hidden', 'bg', 'pad', 'align', 'anim', 'name', 'props')) then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    if coalesce(v_sec->>'id', '') !~ '^[a-z0-9]{4,24}$' or (v_sec->>'id') = any (v_ids) then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    v_ids := v_ids || (v_sec->>'id');
    if coalesce(v_sec->>'variant', '') !~ '^[a-z]{0,12}$' or coalesce(v_sec->>'bg', '') !~ '^[a-z]{0,10}$'
       or coalesce(v_sec->>'pad', '') !~ '^[a-z]{0,4}$' or coalesce(v_sec->>'align', '') !~ '^[a-z]{0,10}$'
       or coalesce(v_sec->>'anim', '') !~ '^[a-z]{0,10}$' or coalesce(v_sec->>'name', '') !~ '^([a-z][a-z0-9-]{0,23})?$'
       or (v_sec ? 'hidden' and jsonb_typeof(v_sec->'hidden') not in ('boolean', 'null')) then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    v_props := coalesce(v_sec->'props', '{}'::jsonb);
    if jsonb_typeof(v_props) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
    -- Texte: höchstens 2000 Zeichen je Feld (Code und freie Fläche haben eigene Grenzen)
    if v_type not in ('code', 'canvas') and exists (
         select 1 from jsonb_path_query(v_props, 'strict $.** ? (@.type() == "string")') x where char_length(x #>> '{}') > 2000) then
      raise exception 'invalid section' using errcode = '22023';
    end if;

    if v_type in ('showcase', 'timeline', 'faq', 'stats') and v_props ? 'items' then
      if jsonb_typeof(v_props->'items') <> 'array' or jsonb_array_length(v_props->'items') > (case when v_type = 'stats' then 6 else 12 end) then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      for v_item in select * from jsonb_array_elements(v_props->'items') loop
        if jsonb_typeof(v_item) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
        -- Bilder nur aus dem eigenen Ordner (wie Bilder der freien Seite)
        v_src := coalesce(v_item->>'src', '');
        if v_src <> '' and v_src !~ ('^(s/)?' || p_uid::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif)$') then
          raise exception 'invalid image' using errcode = '22023';
        end if;
        if coalesce(v_item->>'url', '') <> '' and ((v_item->>'url') !~* '^https?://[^[:space:]]{3,}$' or char_length(v_item->>'url') > 500) then
          raise exception 'invalid section url' using errcode = '22023';
        end if;
      end loop;
    end if;
    if v_type = 'cta' and coalesce(v_props->>'url', '') <> '' and ((v_props->>'url') !~* '^https?://[^[:space:]]{3,}$' or char_length(v_props->>'url') > 500) then
      raise exception 'invalid section url' using errcode = '22023';
    end if;
    if v_type = 'embed' and coalesce(v_props->>'provider', '') <> '' then
      if not ((v_props->>'provider' = 'youtube' and coalesce(v_props->>'eid', '') ~ '^[A-Za-z0-9_-]{11}$')
           or (v_props->>'provider' = 'vimeo' and coalesce(v_props->>'eid', '') ~ '^[0-9]{6,12}$')
           or (v_props->>'provider' = 'spotify' and coalesce(v_props->>'eid', '') ~ '^(track|album|playlist|episode|show|artist)/[A-Za-z0-9]{22}$')) then
        raise exception 'invalid embed' using errcode = '22023';
      end if;
      -- Video / Musik nur als eigenes Projekt (Community-Richtlinien, Regel 8)
      if coalesce(v_props->>'own', '') <> 'true' then raise exception 'embed not confirmed as own content' using errcode = '22023'; end if;
    end if;
    if v_type = 'canvas' then
      v_canvas := v_canvas + 1;
      if v_canvas > 1 or jsonb_typeof(v_props->'page') <> 'object'
         or (v_props->'page' ? 'v' and coalesce(case when jsonb_typeof(v_props->'page'->'v') = 'number' then (v_props->'page'->'v')::numeric end <> 1, true))
         or v_props->'page' ?| array['sections', 'theme', 'css'] then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      perform public.page_check_v1(v_props->'page', p_uid, false);
    end if;
    if v_type = 'code' then
      v_code := v_code + 1;
      if not v_paid then raise exception 'custom code needs plus' using errcode = '42501'; end if;
      if v_code > 3 or jsonb_typeof(coalesce(v_props->'html', '""'::jsonb)) <> 'string' or char_length(coalesce(v_props->>'html', '')) > 16000 then
        raise exception 'invalid section' using errcode = '22023';
      end if;
    end if;
  end loop;

  -- Inhaltsfilter über alle Texte der Abschnitte (nur wenn die Funktion installiert ist)
  if to_regprocedure('public.content_problem(text)') is not null then
    select string_agg(x #>> '{}', E'\n') into v_txt
      from jsonb_path_query(p_page->'sections', 'lax $[*].props.** ? (@.type() == "string")') x;
    execute 'select public.content_problem($1)' into v_reason using coalesce(v_txt, '');
    if v_reason is not null then
      raise exception 'XYNTAL_MODERATION:%', v_reason using errcode = 'P0001';
    end if;
  end if;
end;
$$;
revoke execute on function public.page_check(jsonb, uuid, boolean) from public, anon, authenticated;

-- ---------- Öffentliche Karte ----------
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
      when jsonb_typeof(c.page->'sections') = 'array' and coalesce(case when jsonb_typeof(c.page->'v') = 'number' then (c.page->'v')::numeric end = 2, false) then
        jsonb_set(c.page, '{sections}', coalesce((select jsonb_agg(s.value order by s.ord)
                                                   from jsonb_array_elements(c.page->'sections') with ordinality s(value, ord)
                                                   where (s.value->'hidden') is distinct from 'true'::jsonb), '[]'::jsonb))
      else c.page end as page) pg
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$';
$$;
revoke execute on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

commit;
