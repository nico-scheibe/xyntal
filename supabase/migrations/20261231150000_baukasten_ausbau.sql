-- Baukasten der Profilseite, Ausbau Release 1: sechs neue Abschnitte, Overlays je Abschnitt, Überschrift-Schrift.
--
-- page_check() (Baukasten-Seite, "v": 2) kennt zusätzlich:
-- • Abschnitte gallery (Galerie), voices (Stimmen), logos (Kunden & Partner), now (Gerade dran), motto (Leitsatz),
--   club (Xyntal-Club). Ihre Felder werden einzeln geprüft (public.page_check_fields): nur bekannte Schlüssel,
--   Texte mit denselben Höchstlängen wie in public/profile-kit.js, Schalter als Wahrheitswert, Auswahlfelder aus
--   festen Listen, Bilder nur aus dem eigenen Ordner, Links nur http(s). Listen: Galerie und Logos höchstens 12,
--   Stimmen höchstens 6 Einträge. now.stamp ist leer oder „YYYY-MM“. club höchstens einmal pro Seite.
-- • Je Abschnitt das Feld ov (Overlays): Liste von { k, c, o, d, m } – k aus der festen Liste der Abschnitts-Overlays
--   (snow bleibt exklusiv der Freien Fläche vorbehalten), c „accent“/„accent2“/„text“/#rrggbb, o Deckkraft 10–100 in
--   5er-Schritten (top-Overlays grain/vignette/scan höchstens 60), d Dichte 1–5, m Bewegung (Wahrheitswert).
--   Höchstens 3; mehr als 1 nur mit Plus ('overlays needs plus', 42501 – wie eigenes CSS).
-- • Theme-Schlüssel fontHead (Überschriftschrift, Kleinbuchstaben wie font). Ohne Plus muss fontHead gleich der
--   Textschrift sein (fehlt font, gilt die Schrift des Themes) oder eines der 8 Schriftpaare ergeben
--   (Überschrift/Text): plex/plex, grotesk/manrope, archivo/plex, serif/manrope, serif/serif, bricolage/inter,
--   mono/plex, manrope/inter. Sonst 'font mix needs plus' (42501).
-- Alles andere ist 1:1 aus 20261231140000_versteckte_abschnitte.sql übernommen (inkl. Baukasten-Erkennung über die
-- Zahl v und der Prüfung der Freien Fläche). Die Overlays der Freien Fläche (page_check_v1, aus
-- 20261111120000_design_unlocks.sql) sind kurze Namen ^[a-z]{1,16}$ – die neuen glow und waves gehen dort schon
-- durch, page_check_v1 bleibt deshalb unverändert.
--
-- get_public_card() liefert zusätzlich member_since: nur Jahr und Monat der Profilanlage („YYYY-MM“, Zeitzone
-- Europe/Berlin) – für „Mitglied seit“ im Abschnitt Xyntal-Club. Nicht-Besitzer bekommen es nur, wenn die
-- ausgelieferte Baukasten-Seite einen Abschnitt club hat, dessen props.since nicht false ist (Muster wie views).
-- Außerdem filtert sie für Nicht-Besitzer Abschnitte voices/logos heraus, solange props.ok nicht true ist (die
-- Person hat nicht bestätigt, dass sie Stimmen/Logos zeigen darf). Sonst 1:1 aus 20261231140000 (Filter für
-- versteckte Abschnitte und Aufrufe unverändert).
--
-- Bestehende Seiten (Version 1 und 2) bestehen die Prüfung unverändert.
-- Nach 20261231140000_versteckte_abschnitte.sql ausführen. Darf mehrfach laufen.
-- Test: tests/baukasten_ausbau.sql
-- Rückweg: 20261231140000_versteckte_abschnitte.sql erneut ausführen (stellt page_check und get_public_card her),
--   danach drop function public.page_check_fields(jsonb, jsonb, uuid). Vorher Seiten mit den neuen Abschnitten,
--   ov oder fontHead bereinigen, sonst lassen sie sich nicht mehr speichern.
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
-- Grundlage: page_check() aus 20261231140000_versteckte_abschnitte.sql; neu: Typen, ov, fontHead (siehe Kopf).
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
    elsif v_key in ('preset', 'font', 'fontHead', 'radius', 'density', 'width', 'motion') then
      if coalesce(v_theme->>v_key, '') !~ '^[a-z]{1,16}$' then raise exception 'invalid theme' using errcode = '22023'; end if;
    else
      raise exception 'invalid theme' using errcode = '22023';
    end if;
  end loop;
  -- Überschriftschrift: gleich der Textschrift oder eines der 8 Paare ist gratis, freies Mischen gehört zu Plus.
  -- Fehlt font, gilt die Schrift des Themes (THEMES in profile-kit.js; unbekanntes Theme = xyntal).
  if v_theme ? 'fontHead' and not v_paid then
    v_head := v_theme->>'fontHead';
    v_font := coalesce(v_theme->>'font', case v_theme->>'preset'
      when 'paper' then 'serif' when 'crypto' then 'mono' when 'creative' then 'archivo' when 'space' then 'archivo' else 'plex' end);
    if v_head <> v_font and not ((v_head || '/' || v_font) = any (array['plex/plex', 'grotesk/manrope', 'archivo/plex', 'serif/manrope',
        'serif/serif', 'bricolage/inter', 'mono/plex', 'manrope/inter'])) then
      raise exception 'font mix needs plus' using errcode = '42501';
    end if;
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
                      'gallery', 'voices', 'logos', 'now', 'motto', 'club') then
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
-- Grundlage: get_public_card() aus 20261231140000_versteckte_abschnitte.sql; neu: member_since, Filter voices/logos.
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
      -- Versteckte und unbestätigte Abschnitte (voices/logos ohne ok) sieht nur der Besitzer (gefilterte Seite: pg.page)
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
      -- Mitglied seit (Abschnitt Xyntal-Club): nur Jahr und Monat der Profilanlage. Besitzer immer, sonst nur,
      -- wenn die ausgelieferte Baukasten-Seite einen Abschnitt club hat, der „Mitglied seit“ zeigt (since ≠ false)
      'member_since', case when pg.own or (pg.kit and exists (
                        select 1 from jsonb_array_elements(pg.page->'sections') cs(value)
                        where cs.value->>'type' = 'club' and (cs.value->'props'->'since') is distinct from 'false'::jsonb))
                      then to_char(p.created_at at time zone 'Europe/Berlin', 'YYYY-MM') end,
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
  cross join lateral (select jsonb_typeof(c.page->'sections') = 'array'
      and coalesce(case when jsonb_typeof(c.page->'v') = 'number' then (c.page->'v')::numeric end = 2, false) as kit) k
  cross join lateral (select coalesce(o.own, false) as own, coalesce(k.kit, false) as kit, case
      when o.own then c.page
      when k.kit then
        jsonb_set(c.page, '{sections}', coalesce((select jsonb_agg(s.value order by s.ord)
                                                   from jsonb_array_elements(c.page->'sections') with ordinality s(value, ord)
                                                   where (s.value->'hidden') is distinct from 'true'::jsonb
                                                     and not (coalesce(s.value->>'type', '') in ('voices', 'logos')
                                                              and (s.value->'props'->'ok') is distinct from 'true'::jsonb)), '[]'::jsonb))
      else c.page end as page) pg
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$';
$$;
revoke execute on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

commit;
