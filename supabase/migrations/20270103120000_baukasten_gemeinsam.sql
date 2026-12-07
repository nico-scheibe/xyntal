-- Baukasten der Profilseite: gemeinsame Prüfung für #415 (Ausbau) und #403 (Widgets, Gestaltungspaket).
--
-- 20261231150000_baukasten_ausbau.sql (#415) und 20270101120000_baukasten_widgets_gutscheine.sql (#403) definieren
-- page_check() jeweils ganz neu; je nach Reihenfolge fehlte danach die eine oder die andere Hälfte. Diese Migration
-- legt eine page_check() an, die beides kann:
-- • alles aus #415: Abschnitte gallery, voices, logos, now, motto, club (Felder einzeln über page_check_fields),
--   Overlays je Abschnitt (ov), Theme-Schlüssel fontHead, Plus-Regeln für Overlays und Schrift-Mischung;
-- • aus #403: Abschnitte timer, products, pricing, booking, team, stack, repos, terminal, bars (Listen bis 12, Zahlen und
--   Pakete 6, Tech-Stack 24; Zahlen ganz 0–100; Links http(s); Countdown-Zeitpunkt ISO in UTC), Theme-Schlüssel fx und
--   das Gestaltungspaket: Premium-Themes luxe/aurora/holo/noir oder ein Effekt nur mit design_pack_ok()
--   ('design pack needed', 42501). Plus zählt dafür nicht.
-- • Die Abschnitte reviews/gallery/logos aus #403 gibt es nicht mehr: Stimmen = voices, Galerie und Logos wie in #415.
-- page_check_fields() wird unverändert aus #415 neu angelegt, damit die Migration auch läuft, wenn #415 fehlt.
-- design_pack_ok() kommt aus 20270101120000. get_public_card(), card_look_allowed() und die Cosmetics-Regeln
-- (20270102120000_cosmetics_aussehen.sql) bleiben unberührt.
-- Bestehende Seiten (Version 1 und 2) bestehen die Prüfung unverändert.
-- Nach 20270101120000_baukasten_widgets_gutscheine.sql ausführen. Darf mehrfach laufen.
-- Test: tests/baukasten_gemeinsam.sql
begin;

-- ---------- Felder eines Abschnitts (neue Typen) ----------
-- p_spec: { schlüssel: regel }. Regeln: "t<N>" Text bis N Zeichen, "b" Wahrheitswert, "u" Link (http/https, ≤ 500),
-- "i" eigenes Bild, "stamp" leer oder YYYY-MM, "s:a,b,c" einer der Werte; Objekt { "max": N, "fields": {…} } = Liste.
-- Fehlende Schlüssel und null sind erlaubt (Standardwerte im Browser), unbekannte nicht.
create or replace function public.page_check_fields(p_obj jsonb, p_spec jsonb, p_uid uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_key text;
  v_val jsonb;
  v_rule jsonb;
  v_r text;
  v_item jsonb;
begin
  if jsonb_typeof(p_obj) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
  for v_key, v_val in select * from jsonb_each(p_obj) loop
    v_rule := p_spec->v_key;
    if v_rule is null then raise exception 'invalid section' using errcode = '22023'; end if;
    if jsonb_typeof(v_val) = 'null' then continue; end if;
    if jsonb_typeof(v_rule) = 'object' then
      if jsonb_typeof(v_val) <> 'array' or jsonb_array_length(v_val) > (v_rule->>'max')::int then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      for v_item in select * from jsonb_array_elements(v_val) loop
        perform public.page_check_fields(v_item, v_rule->'fields', p_uid);
      end loop;
      continue;
    end if;
    v_r := v_rule #>> '{}';
    if v_r = 'b' then
      if jsonb_typeof(v_val) <> 'boolean' then raise exception 'invalid section' using errcode = '22023'; end if;
      continue;
    end if;
    if jsonb_typeof(v_val) <> 'string' then raise exception 'invalid section' using errcode = '22023'; end if;
    if v_r ~ '^t[0-9]+$' then
      if char_length(v_val #>> '{}') > substr(v_r, 2)::int then raise exception 'invalid section' using errcode = '22023'; end if;
    elsif v_r = 'u' then
      if (v_val #>> '{}') <> '' and ((v_val #>> '{}') !~* '^https?://[^[:space:]]{3,}$' or char_length(v_val #>> '{}') > 500) then
        raise exception 'invalid section url' using errcode = '22023';
      end if;
    elsif v_r = 'i' then
      if (v_val #>> '{}') <> '' and (v_val #>> '{}') !~ ('^(s/)?' || p_uid::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif)$') then
        raise exception 'invalid image' using errcode = '22023';
      end if;
    elsif v_r = 'stamp' then
      if (v_val #>> '{}') !~ '^([0-9]{4}-(0[1-9]|1[0-2]))?$' then raise exception 'invalid section' using errcode = '22023'; end if;
    elsif v_r like 's:%' then
      if not ((v_val #>> '{}') = any (string_to_array(substr(v_r, 3), ','))) then raise exception 'invalid section' using errcode = '22023'; end if;
    else
      raise exception 'invalid section' using errcode = '22023';
    end if;
  end loop;
end;
$$;
revoke execute on function public.page_check_fields(jsonb, jsonb, uuid) from public, anon, authenticated;

-- ---------- Prüfung beim Speichern ----------
-- Grundlage: page_check() aus 20261231150000_baukasten_ausbau.sql (#415), dazu aus 20270101120000 (#403):
-- Widgets, Theme-Schlüssel fx und das Gestaltungspaket.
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
  v_club int := 0;
  v_ids text[] := '{}';
  v_txt text;
  v_reason text;
  v_src text;
  v_ov jsonb;
  v_font text;
  v_head text;
  v_max int;
  -- Neue Abschnitte: Varianten und Felder (wie SECTIONS in public/profile-kit.js)
  v_new jsonb := $spec${
    "gallery": { "variants": ["grid", "mosaic", "row"], "fields": {
      "title": "t80", "ratio": "s:square,landscape,portrait",
      "items": { "max": 12, "fields": { "src": "i", "alt": "t120", "caption": "t120" } } } },
    "voices": { "variants": ["cards", "big"], "fields": {
      "title": "t80", "ok": "b",
      "items": { "max": 6, "fields": { "text": "t400", "name": "t60", "role": "t80", "src": "i", "url": "u" } } } },
    "logos": { "variants": ["row", "grid", "marquee"], "fields": {
      "title": "t80", "mono": "b", "ok": "b",
      "items": { "max": 12, "fields": { "src": "i", "name": "t60", "url": "u" } } } },
    "now": { "variants": ["card", "line"], "fields": {
      "status": "s:open,building,hiring,learning,busy,none", "title": "t80", "text": "t400", "url": "u", "stamp": "stamp" } },
    "motto": { "variants": ["big", "quote"], "fields": { "text": "t200", "author": "t80" } },
    "club": { "variants": ["badge", "card"], "fields": { "title": "t80", "since": "b", "join": "b" } }
  }$spec$::jsonb;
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
    elsif v_key in ('preset', 'font', 'fontHead', 'radius', 'density', 'width', 'motion', 'fx') then
      if coalesce(v_theme->>v_key, '') !~ '^[a-z]{1,16}$' then raise exception 'invalid theme' using errcode = '22023'; end if;
    else
      raise exception 'invalid theme' using errcode = '22023';
    end if;
  end loop;
  -- Überschriftschrift: gleich der Textschrift oder eines der 8 Paare ist gratis, freies Mischen gehört zu Plus.
  -- Fehlt font, gilt die Schrift des Themes (THEMES in profile-kit.js, auch die Premium-Themes; unbekanntes Theme = xyntal).
  if v_theme ? 'fontHead' and not v_paid then
    v_head := v_theme->>'fontHead';
    v_font := coalesce(v_theme->>'font', case v_theme->>'preset'
      when 'paper' then 'serif' when 'crypto' then 'mono' when 'creative' then 'archivo' when 'space' then 'archivo'
      when 'luxe' then 'serif' when 'aurora' then 'archivo' when 'holo' then 'archivo' when 'noir' then 'archivo' else 'plex' end);
    if v_head <> v_font and not ((v_head || '/' || v_font) = any (array['plex/plex', 'grotesk/manrope', 'archivo/plex', 'serif/manrope',
        'serif/serif', 'bricolage/inter', 'mono/plex', 'manrope/inter'])) then
      raise exception 'font mix needs plus' using errcode = '42501';
    end if;
  end if;

  -- Gestaltungspaket: Premium-Themes und Hintergrund-Effekte nur mit Kauf (oder Gutschein) oder als Admin, nicht mit Plus
  if coalesce(v_theme->>'preset', '') in ('luxe', 'aurora', 'holo', 'noir') or coalesce(v_theme->>'fx', 'none') <> 'none' then
    if not public.design_pack_ok(p_uid) then raise exception 'design pack needed' using errcode = '42501'; end if;
  end if;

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
    if v_type not in ('hero', 'about', 'duo', 'skills', 'links', 'text', 'showcase', 'timeline', 'stats', 'faq', 'cta', 'embed', 'spacer', 'canvas', 'code',
                      'gallery', 'voices', 'logos', 'now', 'motto', 'club',
                      'timer', 'products', 'pricing', 'booking', 'team', 'stack', 'repos', 'terminal', 'bars') then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_object_keys(v_sec) k where k not in ('id', 'type', 'variant', 'hidden', 'bg', 'pad', 'align', 'anim', 'name', 'ov', 'props')) then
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
    -- Overlays des Abschnitts: höchstens 3, mehr als eins nur mit Plus
    if v_sec ? 'ov' and jsonb_typeof(v_sec->'ov') <> 'null' then
      if jsonb_typeof(v_sec->'ov') <> 'array' or jsonb_array_length(v_sec->'ov') > 3 then
        raise exception 'invalid overlays' using errcode = '22023';
      end if;
      for v_ov in select * from jsonb_array_elements(v_sec->'ov') loop
        if jsonb_typeof(v_ov) <> 'object'
           or exists (select 1 from jsonb_object_keys(v_ov) k where k not in ('k', 'c', 'o', 'd', 'm'))
           or coalesce(v_ov->>'k', '') not in ('particles', 'network', 'aurora', 'stars', 'glow', 'waves', 'grid', 'dots', 'grain', 'vignette', 'scan')
           or (v_ov ? 'c' and (jsonb_typeof(v_ov->'c') <> 'string' or (v_ov->>'c') !~ '^(accent|accent2|text|#[0-9a-fA-F]{6})$'))
           -- Zahlen nur über case lesen: ein Text darf nicht in den numeric-Cast laufen
           or (v_ov ? 'o' and coalesce(case when jsonb_typeof(v_ov->'o') = 'number' then (v_ov->'o')::numeric end
                 not between 10 and (case when v_ov->>'k' in ('grain', 'vignette', 'scan') then 60 else 100 end)
                 or case when jsonb_typeof(v_ov->'o') = 'number' then (v_ov->'o')::numeric end % 5 <> 0, true))
           or (v_ov ? 'd' and coalesce(case when jsonb_typeof(v_ov->'d') = 'number' then (v_ov->'d')::numeric end not in (1, 2, 3, 4, 5), true))
           or (v_ov ? 'm' and jsonb_typeof(v_ov->'m') <> 'boolean') then
          raise exception 'invalid overlay' using errcode = '22023';
        end if;
      end loop;
      if jsonb_array_length(v_sec->'ov') > 1 and not v_paid then raise exception 'overlays needs plus' using errcode = '42501'; end if;
    end if;
    v_props := coalesce(v_sec->'props', '{}'::jsonb);
    if jsonb_typeof(v_props) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
    -- Texte: höchstens 2000 Zeichen je Feld (Code und freie Fläche haben eigene Grenzen)
    if v_type not in ('code', 'canvas') and exists (
         select 1 from jsonb_path_query(v_props, 'strict $.** ? (@.type() == "string")') x where char_length(x #>> '{}') > 2000) then
      raise exception 'invalid section' using errcode = '22023';
    end if;

    -- Neue Abschnitte: Variante aus der Liste, Felder einzeln
    if v_new ? v_type then
      if coalesce(v_sec->>'variant', '') <> '' and not (v_new->v_type->'variants' ? (v_sec->>'variant')) then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      perform public.page_check_fields(v_props, v_new->v_type->'fields', p_uid);
      if v_type = 'club' then
        v_club := v_club + 1;
        if v_club > 1 then raise exception 'invalid section' using errcode = '22023'; end if;
      end if;
    end if;

    -- Listen der übrigen Abschnitte: höchstens 12 Einträge (Zahlen und Pakete 6, Tech-Stack 24); Bilder nur aus dem
    -- eigenen Ordner, Links nur http(s), Zahlen (Sterne, Prozent) nur ganz von 0 bis 100, keine verschachtelten Werte
    if not (v_new ? v_type) and v_type not in ('canvas', 'code') and v_props ? 'items' then
      v_max := case v_type when 'stats' then 6 when 'pricing' then 6 when 'stack' then 24 else 12 end;
      if jsonb_typeof(v_props->'items') <> 'array' or jsonb_array_length(v_props->'items') > v_max then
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
        if exists (select 1 from jsonb_each(v_item) e where jsonb_typeof(e.value) = 'number'
                    and (e.value::numeric <> trunc(e.value::numeric) or e.value::numeric < 0 or e.value::numeric > 100)) then
          raise exception 'invalid section' using errcode = '22023';
        end if;
        if exists (select 1 from jsonb_each(v_item) e where jsonb_typeof(e.value) not in ('string', 'number', 'boolean', 'null')) then
          raise exception 'invalid section' using errcode = '22023';
        end if;
      end loop;
    end if;
    if v_type in ('cta', 'booking', 'timer') and coalesce(v_props->>'url', '') <> '' and ((v_props->>'url') !~* '^https?://[^[:space:]]{3,}$' or char_length(v_props->>'url') > 500) then
      raise exception 'invalid section url' using errcode = '22023';
    end if;
    -- Countdown: Zeitpunkt als ISO in UTC
    if v_type = 'timer' and coalesce(v_props->>'until', '') <> ''
       and (v_props->>'until') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]{1,3})?)?Z$' then
      raise exception 'invalid section' using errcode = '22023';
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

commit;
