-- Baukasten der Profilseite (Seite Version 2, public/profile-kit.js und public/profile-builder.js).
-- Eine Seite ist { v: 2, theme, sections, css }. Gespeichert wird weiter in waitlist_cards.page / page_draft
-- über save_my_page / save_my_page_draft; nur die Prüfung page_check kennt jetzt beide Formate:
--   * ohne "v": 2 → die bisherige Prüfung der freien Seite (umbenannt in page_check_v1, unverändert)
--   * "v": 2      → Abschnitte, Theme und eigenes CSS; eine „Freie Fläche“ wird mit page_check_v1 geprüft
-- Eigenes CSS und „Eigener Code“ (Widgets) gibt es nur mit Plus (is_premium) oder für Admins.
-- Widgets laufen im Browser nur abgeschottet (public/xp-widget.html, eigene CSP vom Server); geprüft wird hier
-- nur Größe und Anzahl. Eigenes CSS zerlegt und begrenzt profile-kit.js beim Anzeigen; hier zusätzlich
-- ein Riegel gegen alles, was Dateien nachlädt (@import, url() …).
-- Nach 20261111120000_design_unlocks.sql ausführen. Wer page_check später ändert, muss page_check_v1 ändern.

do $$
begin
  if to_regprocedure('public.page_check_v1(jsonb, uuid, boolean)') is null then
    alter function public.page_check(jsonb, uuid, boolean) rename to page_check_v1;
  end if;
end;
$$;
revoke execute on function public.page_check_v1(jsonb, uuid, boolean) from public, anon, authenticated;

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
  if coalesce(p_page->>'v', '') <> '2' then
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
      if v_canvas > 1 or jsonb_typeof(v_props->'page') <> 'object' or coalesce(v_props->'page'->>'v', '') = '2' then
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
