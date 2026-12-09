-- Profilseite mit Wirkung: Die Seite xyntal.com/name zeigt echte Arbeit aus Xyntal und löst etwas aus.
--
-- 1. Vier neue Abschnitte im Baukasten (public/profile-kit.js), höchstens je einer pro Seite:
--    venture  „Mein Vorhaben“: offene Rollen aus den Ausschreibungen der App, Bewerbung mit einem Klick
--             props { title ≤ 80, text ≤ 400, apply bool }, Varianten cards | list
--    proof    „Belegt in Xyntal“: Zahlen aus echter Arbeit und Bewertungen von Teamkollegen
--             props { title ≤ 80, reviews bool, projects bool }, Varianten cards | line
--    updates  „Fortschritt“: erreichte Meilensteine veröffentlichter Projekte; mail = Warteliste bekommt eine Mail
--             props { title ≤ 80, mail bool }, Varianten list | card
--    ask      „Anfrage mit Absicht“: Besucher wählen, worum es geht (Mitmachen, Auftrag, Investieren, Feedback, Kaffee)
--             props { title ≤ 120, text ≤ 400, join, hire, invest, feedback, coffee bool }, Varianten cards | row
--    Die Daten kommen vom App-Server (GET /public/page/:websiteId, server/src/site/publicPage.ts), nie aus der Seite.
--    Ausgangspunkt ist page_check() aus 20270110120000_baukasten_karte.sql, sonst unverändert.
-- 2. Statistik-Funnel: neue Art 'goal' in card_stats_daily (Anfrage gestartet, Bewerbung abgeschickt) über
--    track_card_goal(); card_stats_for() liefert zusätzlich funnel { views, clicks, requests, applies, waitlist }
--    (waitlist = bestätigte Einträge im Zeitraum). Grundlage: 20261227120000_links_zeitplan_statistik.sql.
-- 3. Update-Mail: service_card_update_mail(p_uid) gibt dem App-Server die bestätigte Warteliste, wenn die Seite einen
--    sichtbaren Abschnitt updates mit mail = true hat – höchstens einmal in 20 Stunden (waitlist_cards.update_mailed_at).
--    Die Einwilligung der Warteliste („wenn es Neuigkeiten gibt“) deckt das; jede Mail enthält den Link zum Austragen.
-- Nach 20270110120000_baukasten_karte.sql ausführen. Darf mehrfach laufen. Bestehende Seiten bestehen die Prüfung unverändert.
-- Wer page_check später ändert, geht von DIESER Fassung aus.
-- Test: tests/seite_wirkung.sql
-- Rückgängig: Abschnitte venture/proof/updates/ask aus Seiten entfernen, dann page_check aus 20270110120000 erneut einspielen.
begin;

-- ---------- Prüfung beim Speichern ----------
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
  v_place jsonb;
  v_map int := 0;
  v_once text[] := '{}';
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
    "club": { "variants": ["badge", "card"], "fields": { "title": "t80", "since": "b", "join": "b" } },
    "venture": { "variants": ["cards", "list"], "fields": { "title": "t80", "text": "t400", "apply": "b" } },
    "proof": { "variants": ["cards", "line"], "fields": { "title": "t80", "reviews": "b", "projects": "b" } },
    "updates": { "variants": ["list", "card"], "fields": { "title": "t80", "mail": "b" } },
    "ask": { "variants": ["cards", "row"], "fields": {
      "title": "t120", "text": "t400", "join": "b", "hire": "b", "invest": "b", "feedback": "b", "coffee": "b" } },
    "buttons": { "variants": ["row", "stack", "grid"], "fields": {
      "title": "t80", "text": "t300", "size": "s:s,m,l", "shape": "s:pill,soft,sharp",
      "items": { "max": 6, "fields": {
        "label": "t40", "url": "u", "icon": "t4", "look": "s:fill,outline,glass,glow,gradient,soft",
        "fx": "s:none,lift,glow,shine,pulse", "c": "s:accent,accent2,text" } } } }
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
                      'timer', 'products', 'pricing', 'booking', 'team', 'stack', 'repos', 'terminal', 'bars', 'buttons', 'map',
                      'venture', 'proof', 'updates', 'ask') then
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
      -- Abschnitte mit Daten aus der App: höchstens einer je Typ
      if v_type in ('venture', 'proof', 'updates', 'ask') then
        if v_type = any (v_once) then raise exception 'invalid section' using errcode = '22023'; end if;
        v_once := v_once || v_type;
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
    -- Karte: Ort als Objekt mit Zahlen im gültigen Bereich (Zahlen nur über case lesen, Text darf nicht in den Cast laufen)
    if v_type = 'map' then
      v_map := v_map + 1;
      if v_map > 1 or coalesce(v_sec->>'variant', '') not in ('', 'wide')
         or exists (select 1 from jsonb_object_keys(v_props) k where k not in ('title', 'place', 'precision'))
         or (v_props ? 'title' and jsonb_typeof(v_props->'title') <> 'null'
             and (jsonb_typeof(v_props->'title') <> 'string' or char_length(v_props->>'title') > 80))
         or (v_props ? 'precision' and jsonb_typeof(v_props->'precision') <> 'null'
             and (jsonb_typeof(v_props->'precision') <> 'string' or (v_props->>'precision') not in ('city', 'exact'))) then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      v_place := v_props->'place';
      if v_place is not null and jsonb_typeof(v_place) <> 'null' then
        if jsonb_typeof(v_place) <> 'object'
           or exists (select 1 from jsonb_object_keys(v_place) k where k not in ('label', 'lat', 'lng', 'city', 'country'))
           or jsonb_typeof(v_place->'label') is distinct from 'string'
           or char_length(btrim(v_place->>'label')) = 0 or char_length(v_place->>'label') > 200
           or coalesce(case when jsonb_typeof(v_place->'lat') = 'number' then (v_place->'lat')::numeric end not between -90 and 90, true)
           or coalesce(case when jsonb_typeof(v_place->'lng') = 'number' then (v_place->'lng')::numeric end not between -180 and 180, true)
           or (v_place ? 'city' and jsonb_typeof(v_place->'city') <> 'null'
               and (jsonb_typeof(v_place->'city') <> 'string' or char_length(v_place->>'city') > 120))
           or (v_place ? 'country' and jsonb_typeof(v_place->'country') <> 'null'
               and (jsonb_typeof(v_place->'country') <> 'string' or char_length(v_place->>'country') > 120)) then
          raise exception 'invalid map place' using errcode = '22023';
        end if;
      end if;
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

-- ---------- Statistik: Ziele (Funnel) ----------
alter table public.card_stats_daily drop constraint if exists card_stats_daily_kind_check;
alter table public.card_stats_daily add constraint card_stats_daily_kind_check check (kind in ('view', 'click', 'goal'));

-- Ein Besucher hat auf der Seite eine Anfrage gestartet ('request') oder sich auf eine Rolle beworben ('apply').
-- Wie track_card_event: nur öffentliche, nicht gesperrte Seiten, eigener Besuch zählt nicht, nur Tageszähler.
create or replace function public.track_card_goal(p_handle text, p_goal text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  if p_goal not in ('request', 'apply') then return; end if;
  select c.user_id into v_uid from public.waitlist_cards c
   where c.handle = lower(trim(coalesce(p_handle, ''))) and c.is_public and c.user_id is not null;
  if v_uid is null or v_uid = coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then return; end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and public.ban_active(p.banned, p.banned_until)) then return; end if;
  insert into public.card_stats_daily as s (user_id, day, kind, link_id, dim, val, n)
  values (v_uid, v_day, 'goal', p_goal, 'total', '', 1)
  on conflict (user_id, day, kind, link_id, dim, val) do update set n = s.n + 1;
end;
$$;
revoke execute on function public.track_card_goal(text, text) from public;
grant execute on function public.track_card_goal(text, text) to anon, authenticated;

-- Grundlage: card_stats_for() aus 20261227120000_links_zeitplan_statistik.sql; neu nur funnel.
create or replace function public.card_stats_for(p_uid uuid, p_days int, p_detail boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  with span as (
    select greatest(1, least(coalesce(p_days, 7), case when p_detail then 365 else 7 end)) as days,
           (now() at time zone 'Europe/Berlin')::date as today
  ), rows as (
    select s.* from public.card_stats_daily s, span
     where s.user_id = p_uid and s.day > span.today - span.days
  ), dims as (
    select r.kind, r.dim, r.val, sum(r.n)::bigint as n from rows r
     where r.dim in ('ref', 'device', 'country') group by r.kind, r.dim, r.val
  )
  select jsonb_build_object(
    'days', (select days from span),
    'detail', p_detail,
    'funnel', jsonb_build_object(
      'views', coalesce((select sum(n) from rows where kind = 'view' and dim = 'total'), 0),
      'clicks', coalesce((select sum(n) from rows where kind = 'click' and dim = 'total'), 0),
      'requests', coalesce((select sum(n) from rows where kind = 'goal' and link_id = 'request'), 0),
      'applies', coalesce((select sum(n) from rows where kind = 'goal' and link_id = 'apply'), 0),
      'waitlist', (select count(*) from public.card_waitlist w, span
                    where w.owner = p_uid and w.confirmed_at is not null
                      and (w.confirmed_at at time zone 'Europe/Berlin')::date > span.today - span.days)),
    'totals', jsonb_build_object(
      'views', coalesce((select sum(n) from rows where kind = 'view' and dim = 'total'), 0),
      'clicks', coalesce((select sum(n) from rows where kind = 'click' and dim = 'total'), 0)),
    'all_time', jsonb_build_object(
      'views', coalesce((select max(c.page_views) from public.waitlist_cards c where c.user_id = p_uid), 0),
      'clicks', coalesce((select sum(l.clicks) from public.profile_links l where l.user_id = p_uid), 0)),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day,
               'views', coalesce((select sum(n) from rows r where r.day = d.day and r.kind = 'view' and r.dim = 'total'), 0),
               'clicks', coalesce((select sum(n) from rows r where r.day = d.day and r.kind = 'click' and r.dim = 'total'), 0))
             order by d.day)
        from (select generate_series(span.today - span.days + 1, span.today, interval '1 day')::date as day from span) d), '[]'::jsonb),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title,
               'clicks', coalesce((select sum(n) from rows r where r.kind = 'click' and r.dim = 'total' and r.link_id = l.id::text), 0),
               'all_time', l.clicks)
             order by l.position, l.created_at)
        from public.profile_links l where l.user_id = p_uid), '[]'::jsonb),
    'referrers', case when p_detail then coalesce((select jsonb_agg(jsonb_build_object('name', val, 'n', n) order by n desc, val)
                                                     from dims where kind = 'view' and dim = 'ref'), '[]'::jsonb) end,
    'devices', case when p_detail then coalesce((select jsonb_agg(jsonb_build_object('name', val, 'n', n) order by n desc, val)
                                                   from dims where kind = 'view' and dim = 'device'), '[]'::jsonb) end,
    'countries', case when p_detail then coalesce((select jsonb_agg(jsonb_build_object('name', val, 'n', n) order by n desc, val)
                                                     from dims where kind = 'view' and dim = 'country'), '[]'::jsonb) end);
$$;
revoke execute on function public.card_stats_for(uuid, int, boolean) from public, anon, authenticated, service_role;

-- ---------- Update-Mail an die Warteliste ----------
alter table public.waitlist_cards add column if not exists update_mailed_at timestamptz;

create or replace function public.service_card_update_mail(p_uid uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_card public.waitlist_cards%rowtype;
begin
  select * into v_card from public.waitlist_cards c where c.user_id = p_uid and c.is_public;
  if v_card.id is null then return null; end if;
  if exists (select 1 from public.profiles p where p.id = p_uid and public.ban_active(p.banned, p.banned_until)) then return null; end if;
  -- Nur mit sichtbarem Abschnitt updates und eingeschalteter Mail in der veröffentlichten Seite
  if not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(v_card.page->'sections') = 'array'
                                                         then v_card.page->'sections' else '[]'::jsonb end) s
                  where s->>'type' = 'updates' and coalesce((s->>'hidden')::boolean, false) = false
                    and coalesce((s->'props'->>'mail')::boolean, false)) then
    return null;
  end if;
  if v_card.update_mailed_at is not null and v_card.update_mailed_at > now() - interval '20 hours' then return null; end if;
  update public.waitlist_cards set update_mailed_at = now() where id = v_card.id;
  return jsonb_build_object('name', v_card.name, 'handle', v_card.handle, 'recipients', coalesce((
    select jsonb_agg(jsonb_build_object('email', w.email, 'token', w.token) order by w.confirmed_at)
      from (select * from public.card_waitlist w where w.owner = p_uid and w.confirmed_at is not null
             order by w.confirmed_at limit 500) w), '[]'::jsonb));
end;
$$;
revoke execute on function public.service_card_update_mail(uuid) from public, anon, authenticated;
grant execute on function public.service_card_update_mail(uuid) to service_role;

commit;
