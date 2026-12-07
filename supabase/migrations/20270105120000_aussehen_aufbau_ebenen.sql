-- Aufbau und Overlay der Seite xyntal.com/name: zwei neue Schlüssel im Aussehen, nur mit dem Gestaltungspaket.
--
-- • Neue Schlüssel in waitlist_cards.look (Gegenstück: OPTIONS in public/card-look.js):
--   'layout'  = Aufbau der Seite: 'standard' (free) | 'karte' | 'portfolio' | 'magazin' | 'buehne' (pack)
--   'overlay' = eine Ebene über die ganze Seite: 'none' (free) | 'snow' | 'stardust' | 'grain' | 'rain' |
--               'fireflies' | 'scanlines' (pack)
--   Geprüft wie font/fx über card_look_options(): unbekannte Werte und Nicht-Text fallen weg, ohne Freischaltung
--   (card_look_allowed = design_pack_ok: Kauf, Gutschein oder Admin, NICHT Plus) fallen die Paket-Werte weg →
--   die Seite zeigt Standard-Aufbau und kein Overlay. 'standard' und 'none' dürfen gespeichert werden.
-- • card_look_options() neu definiert: wortgleich aus 20261228120000_seite_aussehen_gestaltungspaket.sql,
--   neu allein 'layout' und 'overlay'. get_my_card_look liefert die Liste ('options') mit an den Editor.
-- • card_look_clean neu definiert: wortgleich aus 20270102120000_cosmetics_aussehen.sql, neu allein 'layout'
--   und 'overlay' in der Schleife der geprüften Schlüssel.
-- • Unverändert: save_my_card_look (ohne Paket fallen layout/overlay beim Speichern weg wie font/fx/cursor),
--   get_card_look, get_my_card_look (lesen über card_look_clean / card_look_options), get_member_cards (nur
--   deco, plate, still), Grenze 2400 Bytes (layout und overlay brauchen zusammen höchstens 44 Bytes; der
--   größtmögliche gesäuberte Look bleibt darunter, siehe Test).
--
-- Nach 20270102120000_cosmetics_aussehen.sql ausführen (bricht sonst ab). Darf mehrfach laufen.
-- Test: tests/aussehen_aufbau_ebenen.sql
begin;

-- ---------- Voraussetzung ----------
do $$ begin
  if to_regprocedure('public.card_look_clean(jsonb, uuid, boolean)') is null
     or to_regprocedure('public.design_pack_ok(uuid)') is null
     or not exists (select 1 from pg_catalog.pg_constraint where conname = 'waitlist_cards_look_check'
                     and pg_catalog.pg_get_constraintdef(oid) like '%<= 2400%') then
    raise exception 'Cosmetics im Aussehen fehlen: erst 20270102120000_cosmetics_aussehen.sql einspielen';
  end if;
end $$;

-- ---------- Werte und Stufen ----------
-- (Gegenstück: OPTIONS in public/card-look.js)
create or replace function public.card_look_options()
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'font',   jsonb_build_object('sans', 'free', 'serif', 'free', 'display', 'pack', 'mono', 'pack', 'rounded', 'pack'),
    'fx',     jsonb_build_object('none', 'free', 'gradient', 'pack', 'shimmer', 'pack', 'glow', 'pack', 'type', 'pack'),
    'avatar', jsonb_build_object('circle', 'free', 'rounded', 'free', 'square', 'free', 'hexagon', 'pack', 'blob', 'pack', 'star', 'pack'),
    'cursor', jsonb_build_object('default', 'free', 'dot', 'pack', 'ring', 'pack', 'glow', 'pack'),
    'layout', jsonb_build_object('standard', 'free', 'karte', 'pack', 'portfolio', 'pack', 'magazin', 'pack', 'buehne', 'pack'),
    'overlay', jsonb_build_object('none', 'free', 'snow', 'pack', 'stardust', 'pack', 'grain', 'pack', 'rain', 'pack',
                                  'fireflies', 'pack', 'scanlines', 'pack'));
$$;
grant execute on function public.card_look_options() to anon, authenticated, service_role;

-- ---------- Säubern ----------
-- Grundlage: card_look_clean aus 20270102120000_cosmetics_aussehen.sql. Neu allein: 'layout' und 'overlay'.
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
  foreach v_key in array array['font', 'fx', 'avatar', 'cursor', 'layout', 'overlay'] loop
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
  -- Ohne Bewegung: für alle, nur boolean true
  if p_look->'still' = 'true'::jsonb then v_out := v_out || jsonb_build_object('still', true); end if;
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
          -- 'none' bleibt: „Ohne Rahmen“ in diesem Bereich (passt auf das Muster der Kennungen)
          if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' then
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

notify pgrst, 'reload schema';

commit;
