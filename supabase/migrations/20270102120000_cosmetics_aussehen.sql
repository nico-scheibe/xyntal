-- Profil-Designs (Cosmetics) im Aussehen der Karte: nur mit dem Gestaltungspaket.
--
-- • Neue Schlüssel in waitlist_cards.look: 'deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'
--   (Text, Kennung ^[a-z0-9][a-z0-9.-]{0,47}$) und 'frames' (Objekt mit den Schlüsseln card, profile,
--   nameplate, message, banner, page; Werte als Kennung wie oben). 'none' oder fehlend = nichts.
--   Ausnahme frames: dort bleibt 'none' stehen („Ohne Rahmen“ in diesem Bereich, auch wenn 'frame' gesetzt ist);
--   fehlend = Standard (Karte: 'frame', übrige Bereiche: kein Rahmen).
--   Unbekannte Schlüssel, ungültige Kennungen und Nicht-Text-Werte werden beim Säubern verworfen.
-- • Alle diese Schlüssel gehören zum Gestaltungspaket (card_look_allowed = design_pack_ok: Kauf, Gutschein
--   oder Admin, NICHT Plus). Ohne Freischaltung lässt card_look_clean sie weg: get_card_look und
--   get_member_cards zeigen sie erst wieder, wenn das Paket da ist. Kein neuer Kaufweg, keine Preise.
--   Wunsch nico 07.12.2026: „Premium-Designs ins Gestaltungspaket, nicht mit Plus“.
-- • save_my_card_look (neu definiert, gleiche Signatur und Rechte): Ohne Paket bleiben gespeicherte Designs
--   erhalten; man kann sie nur ENTFERNEN, nicht setzen oder ändern. Je Design-Schlüssel und je frames-Bereich:
--   fehlt er im neuen look → entfernt; sonst bleibt der gespeicherte Wert (gleich oder anders: der neue Wert wird
--   nicht übernommen; war nichts gespeichert, bleibt nichts). 'still' bleibt frei. Mit Paket wie bisher.
-- • card_look_clean wird komplett neu definiert; die Logik für font, fx, avatar, cursor, music und wl bleibt gleich.
-- • Grenze für look von 1200 auf 2400 Bytes angehoben (Constraint waitlist_cards_look_check unter gleichem
--   Namen neu angelegt).
-- • 'still' (nur boolean true): „Ohne Bewegung“ – Designs ohne Animationen, Effekt nur als ruhiges Endbild.
--   Frei, ohne Paket (eine Einschränkung, kein Design).
-- • get_member_cards(): wortgleich aus 20261209130000_creator_abzeichen.sql (gleiche Signatur, Rechte und
--   Felder), neu allein 'look' – NUR deco, plate und still, und nur, wenn card_look_allowed des Karteninhabers
--   gilt (gesäubert über card_look_clean). Ohne Paket oder ohne diese Schlüssel fehlt 'look'. Die Liste
--   zeigt die Designs statisch (public/pages/mitglieder.js).
-- • card_look_allowed(uuid) ist nur noch intern (kein execute für authenticated): Der Paket-Status fremder
--   Konten lässt sich nicht abfragen. Die Upload-Regel „Xyntal eigene Musik hochladen“ (Eimer card-audio,
--   20261228120000) prüft darum über get_my_design_pack() (nur das eigene Konto) – sonst unverändert.
--
-- Nach 20270101120000_baukasten_widgets_gutscheine.sql ausführen (bricht sonst ab). Darf mehrfach laufen.
-- Test: tests/cosmetics_aussehen.sql
begin;

-- ---------- Voraussetzung ----------
do $$ begin
  if to_regprocedure('public.design_pack_ok(uuid)') is null or to_regprocedure('public.get_my_design_pack()') is null then
    raise exception 'Gestaltungspaket fehlt (public.design_pack_ok): erst 20270101120000_baukasten_widgets_gutscheine.sql einspielen';
  end if;
end $$;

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

-- ---------- Speichern ----------
-- Grundlage: save_my_card_look aus 20261228120000_seite_aussehen_gestaltungspaket.sql. Neu allein: ohne Paket
-- bleiben gespeicherte Designs stehen (nur Entfernen wirkt, siehe Kopf).
create or replace function public.save_my_card_look(p_look jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean;
  v_clean jsonb;
  v_old jsonb;
  v_new jsonb;
  v_frames jsonb;
  v_key text;
  v_rows int;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = v_uid and public.ban_active(banned, banned_until)) then
    raise exception 'account banned' using errcode = '42501';
  end if;
  if p_look is null or jsonb_typeof(p_look) <> 'object' then raise exception 'look must be an object' using errcode = '22023'; end if;
  if coalesce(p_look->>'music', '') <> '' and coalesce(p_look->>'music_own', '') <> 'true' then
    raise exception 'XYNTAL_LOOK:music_own' using errcode = '22023';
  end if;
  v_allowed := public.card_look_allowed(v_uid);
  v_clean := public.card_look_clean(p_look, v_uid, v_allowed);
  if not v_allowed then
    -- Gespeicherte und gewünschte Designs (beide gesäubert, als hätte man das Paket)
    select c.look into v_old from public.waitlist_cards c where c.user_id = v_uid order by c.handle nulls last limit 1;
    v_old := public.card_look_clean(coalesce(v_old, '{}'::jsonb), v_uid, true);
    v_new := public.card_look_clean(p_look, v_uid, true);
    foreach v_key in array array['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'] loop
      if v_new ? v_key and v_old ? v_key then v_clean := v_clean || jsonb_build_object(v_key, v_old->v_key); end if;
    end loop;
    v_frames := '{}'::jsonb;
    foreach v_key in array array['card', 'profile', 'nameplate', 'message', 'banner', 'page'] loop
      if coalesce(v_new->'frames' ? v_key, false) and coalesce(v_old->'frames' ? v_key, false) then
        v_frames := v_frames || jsonb_build_object(v_key, v_old->'frames'->v_key);
      end if;
    end loop;
    if v_frames <> '{}'::jsonb then v_clean := v_clean || jsonb_build_object('frames', v_frames); end if;
  end if;
  update public.waitlist_cards set look = v_clean where user_id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'XYNTAL_LOOK:no_card' using errcode = 'P0002'; end if;
  return public.get_my_card_look();
end;
$$;
revoke execute on function public.save_my_card_look(jsonb) from public, anon;
grant execute on function public.save_my_card_look(jsonb) to authenticated;

-- ---------- Paket-Status nur intern ----------
-- Die Upload-Regel für eigene Musik rief card_look_allowed als authenticated auf; jetzt über get_my_design_pack()
-- (security definer, nur das eigene Konto). Sonst wortgleich aus 20261228120000.
drop policy if exists "Xyntal eigene Musik hochladen" on storage.objects;
create policy "Xyntal eigene Musik hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'card-audio'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(mp3|m4a|ogg|webm)$')
  and coalesce((public.get_my_design_pack()->>'allowed')::boolean, false)
  and public.my_card_audio_count() < 5
  and coalesce((storage.objects.metadata->>'size')::bigint, 0) <= 10485760);
revoke execute on function public.card_look_allowed(uuid) from public, anon, authenticated;

-- ---------- Mitgliederliste ----------
-- Grundlage: get_member_cards() aus 20261209130000_creator_abzeichen.sql. Neu allein: 'look' (deco, plate, still),
-- nur mit Gestaltungspaket des Karteninhabers; sonst fehlt der Schlüssel.
create or replace function public.get_member_cards()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', c.user_id, 'handle', c.handle, 'name', c.name, 'role', c.role, 'level', c.level,
      'skills', to_jsonb(c.skills), 'hours', c.hours, 'mode', c.mode,
      'city', case when h.hidden then '' else c.city end,
      'looking', c.looking, 'pitch', c.pitch,
      'link', case when h.hidden then '' else c.link end,
      'design', coalesce(c.design, '{}'::jsonb),
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      'is_creator', coalesce(p.is_creator, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'avatar_path', case when p.avatar_path ~ '\.jpg$' or p.is_premium then nullif(p.avatar_path, '') end
    ) || case when lk.look <> '{}'::jsonb then jsonb_build_object('look', lk.look) else '{}'::jsonb end
    order by c.created_at desc), '[]'::jsonb)
  from public.waitlist_cards c
  join public.profiles p on p.id = c.user_id
  cross join lateral (select public.card_contact_hidden(c.user_id) as hidden) h
  cross join lateral (
    select case when public.card_look_allowed(c.user_id) then
      (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
         from jsonb_each(public.card_look_clean(c.look, c.user_id, true)) e
        where e.key in ('deco', 'plate', 'still')) end as look
  ) lk
  where p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(c.user_id);
$$;
revoke execute on function public.get_member_cards() from public;
grant execute on function public.get_member_cards() to anon, authenticated;

notify pgrst, 'reload schema';

commit;
