-- Profil-Designs (Cosmetics) im Aussehen der Karte: nur mit dem Gestaltungspaket.
--
-- • Neue Schlüssel in waitlist_cards.look: 'deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'
--   (Text, Kennung ^[a-z0-9][a-z0-9.-]{0,47}$) und 'frames' (Objekt mit den Schlüsseln card, profile,
--   nameplate, message, banner, page; Werte als Kennung wie oben). 'none' oder fehlend = nichts.
--   Unbekannte Schlüssel, ungültige Kennungen und Nicht-Text-Werte werden beim Säubern verworfen.
-- • Alle diese Schlüssel gehören zum Gestaltungspaket (card_look_allowed = design_pack_ok: Kauf, Gutschein
--   oder Admin, NICHT Plus). Ohne Freischaltung fallen sie in card_look_clean weg; gespeichert bleiben sie,
--   get_card_look liefert sie aber erst wieder, wenn das Paket da ist. Kein neuer Kaufweg, keine Preise.
--   Wunsch nico 07.12.2026: „Premium-Designs ins Gestaltungspaket, nicht mit Plus“.
-- • card_look_clean wird komplett neu definiert; die Logik für font, fx, avatar, cursor, music und wl bleibt gleich.
-- • Grenze für look von 1200 auf 2400 Bytes angehoben (Constraint waitlist_cards_look_check unter gleichem
--   Namen neu angelegt).
--
-- Nach 20270101120000_baukasten_widgets_gutscheine.sql ausführen. Darf mehrfach laufen.
-- Test: tests/cosmetics_aussehen.sql
begin;

-- ---------- Größe ----------
-- Gleicher Name wie in 20261228120000: läuft diese ältere Migration erneut, findet sie den Constraint und legt keinen zweiten an.
alter table public.waitlist_cards drop constraint if exists waitlist_cards_look_check;
alter table public.waitlist_cards add constraint waitlist_cards_look_check
  check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 2400);

-- ---------- Säubern ----------
create or replace function public.card_look_clean(p_look jsonb, p_uid uuid, p_allowed boolean)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_opts jsonb := public.card_look_options();
  v_out jsonb := '{}'::jsonb;
  v_key text;
  v_val text;
  v_tier text;
  v_txt text;
  v_frames jsonb;
begin
  if p_look is null or jsonb_typeof(p_look) <> 'object' then return v_out; end if;
  foreach v_key in array array['font', 'fx', 'avatar', 'cursor'] loop
    v_val := p_look->>v_key;
    v_tier := v_opts->v_key->>coalesce(v_val, '');
    if v_tier = 'free' or (v_tier = 'pack' and p_allowed) then v_out := v_out || jsonb_build_object(v_key, v_val); end if;
  end loop;
  -- Eigene Musik: Datei im eigenen Ordner, bestätigt eigene Musik, nur mit Freischaltung
  if p_allowed and coalesce(p_look->>'music', '') ~ ('^' || p_uid::text || '/[0-9a-f-]{36}\.(mp3|m4a|ogg|webm)$')
     and coalesce(p_look->>'music_own', '') = 'true' then
    v_txt := left(regexp_replace(btrim(coalesce(p_look->>'music_title', '')), '[[:cntrl:]]', '', 'g'), 60);
    v_out := v_out || jsonb_build_object('music', p_look->>'music', 'music_own', true, 'music_title', v_txt);
  end if;
  -- Warteliste: für alle
  if coalesce(p_look->>'wl', '') = 'true' then
    v_txt := left(regexp_replace(btrim(coalesce(p_look->>'wl_text', '')), '[[:cntrl:]]', '', 'g'), 80);
    v_out := v_out || jsonb_build_object('wl', true, 'wl_text', v_txt);
  end if;
  -- Profil-Designs (Cosmetics): nur mit Freischaltung, nur Text mit gültiger Kennung, 'none' = nichts
  if p_allowed then
    foreach v_key in array array['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'] loop
      if jsonb_typeof(p_look->v_key) = 'string' then
        v_val := p_look->>v_key;
        if v_val <> 'none' and v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' then
          v_out := v_out || jsonb_build_object(v_key, v_val);
        end if;
      end if;
    end loop;
    if jsonb_typeof(p_look->'frames') = 'object' then
      v_frames := '{}'::jsonb;
      foreach v_key in array array['card', 'profile', 'nameplate', 'message', 'banner', 'page'] loop
        if jsonb_typeof(p_look->'frames'->v_key) = 'string' then
          v_val := p_look->'frames'->>v_key;
          if v_val <> 'none' and v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' then
            v_frames := v_frames || jsonb_build_object(v_key, v_val);
          end if;
        end if;
      end loop;
      if v_frames <> '{}'::jsonb then v_out := v_out || jsonb_build_object('frames', v_frames); end if;
    end if;
  end if;
  return v_out;
end;
$$;
revoke execute on function public.card_look_clean(jsonb, uuid, boolean) from public, anon, authenticated;

commit;
