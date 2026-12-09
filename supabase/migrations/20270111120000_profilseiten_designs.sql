-- Profilseiten-Designs „Aurum“, „Atelier“, „Horizon“: einzeln käuflich (je 8,99 €, Preis kommt vom App-Server), im Store.
--
-- • Neue Tabelle public.design_items: gekaufte Einzelartikel je Website-Konto (auth.users.id, wie design_unlocks).
--   item in ('aurum', 'atelier', 'horizon'), granted_at, revoked_at (Erstattung), reason. RLS an, keine Regel, keine
--   Rechte für anon/authenticated: Lesen und Schreiben nur über die Funktionen unten. Protokoll: design_item_log.
-- • Kauf über den App-Server (nur service_role, service_caller_ok), Aufruf wie beim Gestaltungspaket
--   (POST /rest/v1/rpc/… mit { p_uid, p_item, p_reason }):
--     service_grant_design_item(p_uid uuid, p_item text, p_reason text)  → true; false nur ohne Konto
--     service_revoke_design_item(p_uid uuid, p_item text, p_reason text) → true, wenn widerrufen wurde; sonst false
--   p_uid = Website-Konto (auth.users.id), genau wie p_uid bei service_grant_design_pack / service_revoke_design_pack.
--   Unbekannter Artikel: Fehler 22023.
-- • get_my_design_items() → text[] (authenticated): die Designs, die das eigene Konto nutzen darf (gekauft und nicht
--   widerrufen; Admins alle drei; gesperrte Konten keins). Gegenstück im Store: public/shop-app.js.
-- • card_look_options(): wortgleich aus 20270106120000_karten_motive_sakura.sql, neu allein layout 'aurum', 'atelier',
--   'horizon' mit der Stufe 'item'. Gegenstück: OPTIONS.layout in public/card-look.js.
-- • card_look_clean(): wortgleich aus 20270108120000_design_pakete_entwurf.sql, neu allein: Stufe 'item' gilt nur, wenn
--   der Karteninhaber (p_uid) genau diesen Artikel besitzt (nicht widerrufen) oder Admin ist (design_item_ok). Das
--   Gestaltungspaket schaltet sie NICHT frei. Alle Leser (get_card_look, get_member_cards, get_my_card_look_clean,
--   service_get_card_look, save_my_card_look) filtern damit – auch ein von Hand gebautes look-JSON kommt nicht durch.
-- • save_my_card_look(): wortgleich aus 20270108120000_design_pakete_entwurf.sql, neu allein (am Ende): Ein gespeichertes
--   Profilseiten-Design, das gerade nicht nutzbar ist (Kauf erstattet), bleibt gespeichert, solange die Person den Aufbau
--   nicht selbst ändert (Schlüssel fehlt oder gleicher Wert) – wie gesperrte Design-Teile. Die Anzeige fällt auf
--   'standard' zurück (get_card_look lässt layout weg); nach einem erneuten Kauf ist das Design ohne Zutun wieder da.
--
-- Nach 20270108120000_design_pakete_entwurf.sql ausführen (bricht sonst ab), Reihenfolge nach 20270110120000_baukasten_karte.sql
-- (die neuen Migrationen 20270109120000_nachrichten_deko.sql und 20270110120000_baukasten_karte.sql ändern keine der hier
-- ersetzten Funktionen und liefern kein look.layout aus). Darf mehrfach laufen.
-- Test: tests/profilseiten_designs.sql
begin;

-- ---------- Voraussetzung ----------
do $$ begin
  if to_regprocedure('public.card_look_clean(jsonb, uuid, boolean)') is null
     or to_regprocedure('public.cosmetic_visible(text)') is null
     or to_regprocedure('public.service_caller_ok()') is null
     or not (public.card_look_options()->'font' ? 'mincho') then
    raise exception 'Design-Pakete fehlen: erst 20270106120000_karten_motive_sakura.sql und 20270108120000_design_pakete_entwurf.sql einspielen';
  end if;
end $$;

-- ---------- Gekaufte Einzelartikel ----------
create table if not exists public.design_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  item text not null check (item in ('aurum', 'atelier', 'horizon')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  reason text not null default '' check (char_length(reason) <= 200),
  primary key (user_id, item)
);
alter table public.design_items enable row level security;
revoke all on public.design_items from public, anon, authenticated;

create table if not exists public.design_item_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  item text not null,
  action text not null check (action in ('grant', 'revoke')),
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table public.design_item_log enable row level security;
revoke all on public.design_item_log from public, anon, authenticated;

-- Die Liste der Artikel (Gegenstück: OPTIONS.layout mit Stufe 'item' in public/card-look.js)
create or replace function public.design_item_ids()
returns text[] language sql immutable set search_path = '' as $$
  select array['aurum', 'atelier', 'horizon']::text[];
$$;
revoke execute on function public.design_item_ids() from public, anon, authenticated;

-- Darf das Konto dieses Design nutzen? Gekauft und nicht widerrufen, oder Admin; nie gesperrt.
create or replace function public.design_item_ok(p_uid uuid, p_item text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_item = any (public.design_item_ids()), false)
     and coalesce((select (coalesce(p.is_admin, false) or exists (select 1 from public.design_items d
                             where d.user_id = p_uid and d.item = p_item and d.revoked_at is null))
                          and not public.ban_active(p.banned, p.banned_until)
                     from public.profiles p where p.id = p_uid), false);
$$;
revoke execute on function public.design_item_ok(uuid, text) from public, anon, authenticated;

-- ---------- Kauf über den App-Server ----------
create or replace function public.service_grant_design_item(p_uid uuid, p_item text, p_reason text default 'Profilseiten-Design gekauft')
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_item is null or not (p_item = any (public.design_item_ids())) then raise exception 'unknown design item' using errcode = '22023'; end if;
  if not exists (select 1 from auth.users where id = p_uid) then return false; end if;
  insert into public.design_items (user_id, item, reason)
  values (p_uid, p_item, left(coalesce(p_reason, ''), 200))
  on conflict (user_id, item) do update
     set revoked_at = null, granted_at = now(), reason = excluded.reason
   where public.design_items.revoked_at is not null;
  if found then
    insert into public.design_item_log (user_id, item, action, reason) values (p_uid, p_item, 'grant', left(coalesce(p_reason, ''), 200));
  end if;
  return true;
end;
$$;
revoke execute on function public.service_grant_design_item(uuid, text, text) from public, anon, authenticated;
grant execute on function public.service_grant_design_item(uuid, text, text) to service_role;

create or replace function public.service_revoke_design_item(p_uid uuid, p_item text, p_reason text default 'Kauf erstattet')
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_item is null or not (p_item = any (public.design_item_ids())) then raise exception 'unknown design item' using errcode = '22023'; end if;
  update public.design_items set revoked_at = now(), reason = left(coalesce(p_reason, ''), 200)
   where user_id = p_uid and item = p_item and revoked_at is null;
  if found then
    insert into public.design_item_log (user_id, item, action, reason) values (p_uid, p_item, 'revoke', left(coalesce(p_reason, ''), 200));
    return true;
  end if;
  return false;
end;
$$;
revoke execute on function public.service_revoke_design_item(uuid, text, text) from public, anon, authenticated;
grant execute on function public.service_revoke_design_item(uuid, text, text) to service_role;

-- ---------- Für den Store: eigene Designs ----------
create or replace function public.get_my_design_items()
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return coalesce((select array_agg(i order by i) from unnest(public.design_item_ids()) as i
                    where public.design_item_ok(v_uid, i)), array[]::text[]);
end;
$$;
revoke execute on function public.get_my_design_items() from public, anon;
grant execute on function public.get_my_design_items() to authenticated;

-- ---------- Werte und Stufen des Aussehens ----------
-- (Gegenstück: OPTIONS in public/card-look.js)
create or replace function public.card_look_options()
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'font',   jsonb_build_object('sans', 'free', 'serif', 'free', 'display', 'pack', 'mono', 'pack', 'rounded', 'pack', 'mincho', 'free'),
    'fx',     jsonb_build_object('none', 'free', 'gradient', 'pack', 'shimmer', 'pack', 'glow', 'pack', 'type', 'pack'),
    'avatar', jsonb_build_object('circle', 'free', 'rounded', 'free', 'square', 'free', 'hexagon', 'pack', 'blob', 'pack', 'star', 'pack'),
    'cursor', jsonb_build_object('default', 'free', 'dot', 'pack', 'ring', 'pack', 'glow', 'pack'),
    'layout', jsonb_build_object('standard', 'free', 'karte', 'pack', 'portfolio', 'pack', 'magazin', 'pack', 'buehne', 'pack',
                                 'aurum', 'item', 'atelier', 'item', 'horizon', 'item'),
    'overlay', jsonb_build_object('none', 'free', 'snow', 'pack', 'stardust', 'pack', 'grain', 'pack', 'rain', 'pack',
                                  'fireflies', 'pack', 'scanlines', 'pack'));
$$;
grant execute on function public.card_look_options() to anon, authenticated, service_role;

-- ---------- Säubern ----------
-- Grundlage: card_look_clean aus 20270108120000_design_pakete_entwurf.sql. Neu allein: Stufe 'item' (design_item_ok).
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
    if v_tier = 'free' or (v_tier = 'pack' and p_allowed)
       or (v_tier = 'item' and jsonb_typeof(p_look->v_key) = 'string' and public.design_item_ok(p_uid, v_val)) then
      v_out := v_out || jsonb_build_object(v_key, v_val);
    end if;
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
  -- Profil-Designs (Cosmetics): nur mit Freischaltung, nur Text mit gültiger Kennung, 'none' = nichts,
  -- und nur Teile, die der Abrufende sehen darf (live oder Admin)
  if p_allowed then
    foreach v_key in array array['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'] loop
      if jsonb_typeof(p_look->v_key) = 'string' then
        v_val := p_look->>v_key;
        if v_val <> 'none' and v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and public.cosmetic_visible(v_val) then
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
          if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and (v_val = 'none' or public.cosmetic_visible(v_val)) then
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
-- Grundlage: save_my_card_look aus 20270108120000_design_pakete_entwurf.sql. Neu allein (am Ende): ein gespeichertes,
-- gerade nicht nutzbares Profilseiten-Design bleibt stehen, solange die Person den Aufbau nicht ändert (siehe Kopf).
create or replace function public.save_my_card_look(p_look jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean;
  v_clean jsonb;
  v_old jsonb;
  v_raw jsonb;
  v_new jsonb;
  v_frames jsonb;
  v_key text;
  v_val text;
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
  select c.look into v_raw from public.waitlist_cards c where c.user_id = v_uid order by c.handle nulls last limit 1;
  v_raw := coalesce(v_raw, '{}'::jsonb);
  if not v_allowed then
    -- Gespeicherte und gewünschte Designs (beide gesäubert, als hätte man das Paket)
    v_old := public.card_look_clean(v_raw, v_uid, true);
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
  -- Gesperrte, schon gespeicherte Teile behalten: Ebene leer im Ergebnis, gespeichert war ein für diese Person
  -- unsichtbares Teil, und die Person hat die Ebene nicht geändert (Schlüssel fehlt oder gleicher Wert)
  foreach v_key in array array['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme'] loop
    v_val := v_raw->>v_key;
    if not (v_clean ? v_key) and jsonb_typeof(v_raw->v_key) = 'string' and v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$'
       and v_val <> 'none' and not public.cosmetic_visible(v_val)
       and (not (p_look ? v_key) or p_look->>v_key = v_val) then
      v_clean := v_clean || jsonb_build_object(v_key, v_val);
    end if;
  end loop;
  if jsonb_typeof(v_raw->'frames') = 'object' then
    v_frames := coalesce(v_clean->'frames', '{}'::jsonb);
    foreach v_key in array array['card', 'profile', 'nameplate', 'message', 'banner', 'page'] loop
      v_val := v_raw->'frames'->>v_key;
      if not (v_frames ? v_key) and jsonb_typeof(v_raw->'frames'->v_key) = 'string' and v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$'
         and v_val <> 'none' and not public.cosmetic_visible(v_val)
         and (jsonb_typeof(p_look->'frames') is distinct from 'object' or not (p_look->'frames' ? v_key) or p_look->'frames'->>v_key = v_val) then
        v_frames := v_frames || jsonb_build_object(v_key, v_val);
      end if;
    end loop;
    if v_frames <> '{}'::jsonb then v_clean := v_clean || jsonb_build_object('frames', v_frames); end if;
  end if;
  -- Profilseiten-Design (Stufe 'item'), gespeichert, aber gerade nicht nutzbar (z. B. Kauf erstattet): bleibt
  -- gespeichert, solange die Person den Aufbau nicht ändert (Schlüssel fehlt oder gleicher Wert)
  v_val := v_raw->>'layout';
  if jsonb_typeof(v_raw->'layout') = 'string' and v_val = any (public.design_item_ids())
     and not public.design_item_ok(v_uid, v_val)
     and (not (p_look ? 'layout') or p_look->>'layout' = v_val) then
    v_clean := v_clean || jsonb_build_object('layout', v_val);
  end if;
  update public.waitlist_cards set look = v_clean where user_id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'XYNTAL_LOOK:no_card' using errcode = 'P0002'; end if;
  return public.get_my_card_look();
end;
$$;
revoke execute on function public.save_my_card_look(jsonb) from public, anon;
grant execute on function public.save_my_card_look(jsonb) to authenticated;

-- Falls 20270112120000_designs_besitzer_sichtbar.sql schon lief: dessen Sichtbarkeitsregel (Designs des Besitzers sehen
-- alle) nicht zurückdrehen.
do $$
declare v_def text;
begin
  if to_regprocedure('public.cosmetic_shown(text, uuid)') is not null then
    v_def := pg_get_functiondef('public.card_look_clean(jsonb, uuid, boolean)'::regprocedure);
    if position('public.cosmetic_visible(v_val)' in v_def) > 0 then
      execute replace(v_def, 'public.cosmetic_visible(v_val)', 'public.cosmetic_shown(v_val, p_uid)');
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
