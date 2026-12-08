-- Design-Pakete: Freigabe je Teil (Entwurf / nur Admins / im Store) – serverseitig, nicht nur in der Oberfläche.
--
-- Auftrag nico 08.12.2026 (Nachtschicht): Alle bisherigen Design-Pakete sind nur noch für Admins sichtbar, bis sie
-- überarbeitet sind; neue Kollektionen gehen in den Store. Die Sperre gilt in der Datenbank:
--
-- • Neue Tabelle public.cosmetic_items: jedes Teil des Katalogs (public/cosmetics.json, cosmetics-code.js,
--   cosmetics-kollektionen.js) mit Paket, Typ, Kollektion und status:
--     'entwurf'    in Arbeit, nur Admins
--     'admin_only' fertig gebaut, aber gesperrt (alle bisherigen Pakete), nur Admins
--     'live'       im Store, für alle
--   Lesen per RLS: live für alle, sonst nur Admins (public.is_admin(): Admin mit bestätigter 2FA). Schreiben nur über
--   admin_set_cosmetic_status (Admin), jede Änderung steht in public.cosmetic_status_log.
--   Unbekannte Kennungen (nicht in der Tabelle) gelten als gesperrt. tests/cosmetics-katalog.cjs hält Tabelle und
--   Katalog gleich.
-- • card_look_clean (alle Leser: get_card_look, get_member_cards, get_my_card_look_clean, service_get_card_look,
--   save_my_card_look) lässt Design-Schlüssel (deco, frame, plate, effect, bubble, banner, theme, frames.*) nur durch,
--   wenn das Teil für den ABRUFENDEN sichtbar ist: live, oder der Abrufende ist Admin. So sieht kein Nicht-Admin ein
--   gesperrtes Teil – auch nicht auf dem Profil eines Admins. Admins sehen beim Prüfen alles.
--   Sonst wortgleich aus 20270105120000_aussehen_aufbau_ebenen.sql.
-- • Was Nutzer schon angewendet haben (Entscheidung, im PR begründet): Es fällt in der Anzeige sauber auf den Standard
--   zurück (die Ebene ist einfach leer, kein kaputtes Bild), der gespeicherte Wert BLEIBT in waitlist_cards.look.
--   save_my_card_look behält ihn, solange die Person dieselbe Ebene nicht selbst ändert (gleicher Wert mitgeschickt
--   oder Schlüssel fehlt, weil die Oberfläche ihn nicht kennt). Wird das Paket wieder live, ist das Design ohne
--   Zutun wieder da. Gelöscht wird nichts.
-- • get_cosmetics_access(): für die Oberflächen (Store, Profil-Overlay): {admin, live: [...], draft: [...]}; draft nur
--   für Admins, sonst leer.
-- • admin_set_cosmetic_status(p_ids text[], p_status text): Admin schaltet Teile frei oder sperrt sie.
-- • Wunsch-Links „store“ und „shop“ gesperrt (Shop unter xyntal.com/store).
--
-- Nach 20270105120000_aussehen_aufbau_ebenen.sql ausführen (bricht sonst ab). Darf mehrfach laufen; ein erneuter Lauf
-- überschreibt keinen Status, den ein Admin inzwischen geändert hat.
-- Test: tests/design_pakete_entwurf.sql
begin;

-- ---------- Voraussetzung ----------
do $$ begin
  if to_regprocedure('public.card_look_clean(jsonb, uuid, boolean)') is null
     or to_regprocedure('public.is_admin()') is null
     or not (public.card_look_options() ? 'overlay') then
    raise exception 'Aufbau und Overlay fehlen: erst 20270105120000_aussehen_aufbau_ebenen.sql einspielen';
  end if;
end $$;

-- ---------- Katalog mit Freigabe ----------
create table if not exists public.cosmetic_items (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9.-]{0,47}$'),
  pack_id text check (pack_id is null or pack_id ~ '^[a-z0-9][a-z0-9.-]{0,47}$'),
  typ text not null check (typ in ('avatarDecoration', 'frame', 'nameplate', 'profileEffect', 'messageStyle', 'banner', 'theme')),
  kollektion text not null default '' check (char_length(kollektion) <= 60),
  status text not null default 'entwurf' check (status in ('entwurf', 'admin_only', 'live')),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.cosmetic_items enable row level security;
revoke all on public.cosmetic_items from public, anon, authenticated;
grant select on public.cosmetic_items to anon, authenticated;
drop policy if exists "Design-Teile lesen" on public.cosmetic_items;
create policy "Design-Teile lesen" on public.cosmetic_items for select to anon, authenticated
  using (status = 'live' or (select public.is_admin()));

create table if not exists public.cosmetic_status_log (
  id bigint generated always as identity primary key,
  admin_id uuid,
  item_id text not null,
  old_status text,
  new_status text not null,
  at timestamptz not null default now()
);
alter table public.cosmetic_status_log enable row level security;
revoke all on public.cosmetic_status_log from public, anon, authenticated;
drop policy if exists "Design-Status-Protokoll lesen" on public.cosmetic_status_log;
grant select on public.cosmetic_status_log to authenticated;
create policy "Design-Status-Protokoll lesen" on public.cosmetic_status_log for select to authenticated using ((select public.is_admin()));

-- Alle bisherigen Teile: admin_only. Neue Kollektionen (kol.*): live. Bestehende Zeilen bleiben unverändert.
insert into public.cosmetic_items (id, pack_id, typ, kollektion, status) values
  ('kol.daemmerung.banner', 'kol.daemmerung', 'banner', 'Nacht & Himmel', 'live'),
  ('kol.daemmerung.deko', 'kol.daemmerung', 'avatarDecoration', 'Nacht & Himmel', 'live'),
  ('kol.daemmerung.effekt', 'kol.daemmerung', 'profileEffect', 'Nacht & Himmel', 'live'),
  ('kol.daemmerung.rahmen', 'kol.daemmerung', 'frame', 'Nacht & Himmel', 'live'),
  ('kol.daemmerung.schild', 'kol.daemmerung', 'nameplate', 'Nacht & Himmel', 'live'),
  ('kol.daemmerung.thema', 'kol.daemmerung', 'theme', 'Nacht & Himmel', 'live'),
  ('kol.frost.banner', 'kol.frost', 'banner', 'Natur & Elemente', 'live'),
  ('kol.frost.deko', 'kol.frost', 'avatarDecoration', 'Natur & Elemente', 'live'),
  ('kol.frost.effekt', 'kol.frost', 'profileEffect', 'Natur & Elemente', 'live'),
  ('kol.frost.rahmen', 'kol.frost', 'frame', 'Natur & Elemente', 'live'),
  ('kol.frost.schild', 'kol.frost', 'nameplate', 'Natur & Elemente', 'live'),
  ('kol.frost.thema', 'kol.frost', 'theme', 'Natur & Elemente', 'live'),
  ('kol.jade.banner', 'kol.jade', 'banner', 'Natur & Elemente', 'live'),
  ('kol.jade.deko', 'kol.jade', 'avatarDecoration', 'Natur & Elemente', 'live'),
  ('kol.jade.effekt', 'kol.jade', 'profileEffect', 'Natur & Elemente', 'live'),
  ('kol.jade.rahmen', 'kol.jade', 'frame', 'Natur & Elemente', 'live'),
  ('kol.jade.schild', 'kol.jade', 'nameplate', 'Natur & Elemente', 'live'),
  ('kol.jade.thema', 'kol.jade', 'theme', 'Natur & Elemente', 'live'),
  ('kol.mitternacht.banner', 'kol.mitternacht', 'banner', 'Nacht & Himmel', 'live'),
  ('kol.mitternacht.deko', 'kol.mitternacht', 'avatarDecoration', 'Nacht & Himmel', 'live'),
  ('kol.mitternacht.effekt', 'kol.mitternacht', 'profileEffect', 'Nacht & Himmel', 'live'),
  ('kol.mitternacht.rahmen', 'kol.mitternacht', 'frame', 'Nacht & Himmel', 'live'),
  ('kol.mitternacht.schild', 'kol.mitternacht', 'nameplate', 'Nacht & Himmel', 'live'),
  ('kol.mitternacht.thema', 'kol.mitternacht', 'theme', 'Nacht & Himmel', 'live'),
  ('banner.glut', 'banner.bilder', 'banner', 'Bild-Banner', 'admin_only'),
  ('banner.neon-city', 'banner.bilder', 'banner', 'Bild-Banner', 'admin_only'),
  ('banner.nordlicht', 'banner.bilder', 'banner', 'Bild-Banner', 'admin_only'),
  ('code.banner.aurora', 'pack.aurora', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.glut', 'pack.glut', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.goldader', 'pack.goldader', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.kirschbluete', 'pack.kirschbluete', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.neon-city', 'pack.neon-city', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.nordlicht', 'pack.nordlicht', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.papier', 'pack.papier', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.schiefer', 'pack.schiefer', 'banner', 'Farbe', 'admin_only'),
  ('code.banner.tiefsee', 'pack.tiefsee', 'banner', 'Farbe', 'admin_only'),
  ('code.deko.aurora-ring', 'pack.aurora', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.cyber-halo', 'pack.neon-city', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.flammenring', 'pack.glut', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.goldader', 'pack.goldader', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.goldlorbeer', null, 'avatarDecoration', 'Einzelteile', 'admin_only'),
  ('code.deko.kb-bluetenkranz', 'pack.kirschbluete', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.kb-gluehen', 'pack.kirschbluete', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.kb-orbit', 'pack.kirschbluete', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.kb-zweig', 'pack.kirschbluete', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.kirschbluete', 'pack.kirschbluete', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.orbit', 'pack.nordlicht', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.papier', 'pack.papier', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.schiefer', 'pack.schiefer', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.deko.sternenkrone', null, 'avatarDecoration', 'Einzelteile', 'admin_only'),
  ('code.deko.tiefsee', 'pack.tiefsee', 'avatarDecoration', 'Farbe', 'admin_only'),
  ('code.effekt.aurora-welle', 'pack.aurora', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.glitch-scan', null, 'profileEffect', 'Einzelteile', 'admin_only'),
  ('code.effekt.glut', 'pack.glut', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.goldader', 'pack.goldader', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.goldstaub', null, 'profileEffect', 'Einzelteile', 'admin_only'),
  ('code.effekt.kirschbluete', 'pack.kirschbluete', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.neon-city', 'pack.neon-city', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.nordlicht', 'pack.nordlicht', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.papier', 'pack.papier', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.schiefer', 'pack.schiefer', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.effekt.sternenregen', null, 'profileEffect', 'Einzelteile', 'admin_only'),
  ('code.effekt.tiefsee', 'pack.tiefsee', 'profileEffect', 'Farbe', 'admin_only'),
  ('code.rahmen.8-bit', null, 'frame', 'Einzelteile', 'admin_only'),
  ('code.rahmen.aurora-glow', 'pack.aurora', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.glut', 'pack.glut', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.gold-filigran', null, 'frame', 'Einzelteile', 'admin_only'),
  ('code.rahmen.goldader', 'pack.goldader', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kb-bluetenkette', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kb-eckzweige', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kb-girlande', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kb-goldfaden', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kb-kamon', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kb-leuchtrahmen', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.kirschbluete', 'pack.kirschbluete', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.magma', null, 'frame', 'Einzelteile', 'admin_only'),
  ('code.rahmen.neon-circuit', null, 'frame', 'Einzelteile', 'admin_only'),
  ('code.rahmen.neon-city', 'pack.neon-city', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.nordlicht', 'pack.nordlicht', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.papier', 'pack.papier', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.prisma', null, 'frame', 'Einzelteile', 'admin_only'),
  ('code.rahmen.schiefer', 'pack.schiefer', 'frame', 'Farbe', 'admin_only'),
  ('code.rahmen.tiefsee', 'pack.tiefsee', 'frame', 'Farbe', 'admin_only'),
  ('noir.dornenrose.deko', 'noir.dornenrose', 'avatarDecoration', 'Noir', 'admin_only'),
  ('noir.dornenrose.effekt', 'noir.dornenrose', 'profileEffect', 'Noir', 'admin_only'),
  ('noir.dornenrose.nachricht', 'noir.dornenrose', 'messageStyle', 'Noir', 'admin_only'),
  ('noir.dornenrose.rahmen', 'noir.dornenrose', 'frame', 'Noir', 'admin_only'),
  ('noir.dornenrose.schild', 'noir.dornenrose', 'nameplate', 'Noir', 'admin_only'),
  ('noir.mondsichel.deko', 'noir.mondsichel', 'avatarDecoration', 'Noir', 'admin_only'),
  ('noir.mondsichel.effekt', 'noir.mondsichel', 'profileEffect', 'Noir', 'admin_only'),
  ('noir.mondsichel.nachricht', 'noir.mondsichel', 'messageStyle', 'Noir', 'admin_only'),
  ('noir.mondsichel.rahmen', 'noir.mondsichel', 'frame', 'Noir', 'admin_only'),
  ('noir.mondsichel.schild', 'noir.mondsichel', 'nameplate', 'Noir', 'admin_only'),
  ('noir.rabenschwinge.deko', 'noir.rabenschwinge', 'avatarDecoration', 'Noir', 'admin_only'),
  ('noir.rabenschwinge.effekt', 'noir.rabenschwinge', 'profileEffect', 'Noir', 'admin_only'),
  ('noir.rabenschwinge.nachricht', 'noir.rabenschwinge', 'messageStyle', 'Noir', 'admin_only'),
  ('noir.rabenschwinge.rahmen', 'noir.rabenschwinge', 'frame', 'Noir', 'admin_only'),
  ('noir.rabenschwinge.schild', 'noir.rabenschwinge', 'nameplate', 'Noir', 'admin_only'),
  ('noir.x-siegel.deko', 'noir.x-siegel', 'avatarDecoration', 'Noir', 'admin_only'),
  ('noir.x-siegel.effekt', 'noir.x-siegel', 'profileEffect', 'Noir', 'admin_only'),
  ('noir.x-siegel.nachricht', 'noir.x-siegel', 'messageStyle', 'Noir', 'admin_only'),
  ('noir.x-siegel.rahmen', 'noir.x-siegel', 'frame', 'Noir', 'admin_only'),
  ('noir.x-siegel.schild', 'noir.x-siegel', 'nameplate', 'Noir', 'admin_only'),
  ('theme.aurora', 'pack.aurora', 'theme', 'Farbe', 'admin_only'),
  ('theme.glut', 'pack.glut', 'theme', 'Farbe', 'admin_only'),
  ('theme.goldader', 'pack.goldader', 'theme', 'Farbe', 'admin_only'),
  ('theme.kirschbluete', 'pack.kirschbluete', 'theme', 'Farbe', 'admin_only'),
  ('theme.neon-city', 'pack.neon-city', 'theme', 'Farbe', 'admin_only'),
  ('theme.nordlicht', 'pack.nordlicht', 'theme', 'Farbe', 'admin_only'),
  ('theme.papier', 'pack.papier', 'theme', 'Farbe', 'admin_only'),
  ('theme.schiefer', 'pack.schiefer', 'theme', 'Farbe', 'admin_only'),
  ('theme.tiefsee', 'pack.tiefsee', 'theme', 'Farbe', 'admin_only')
on conflict (id) do nothing;

-- ---------- Sichtbar für den Abrufenden? ----------
-- live: für alle; sonst nur für Admins (auch auf fremden Profilen sieht ein Nicht-Admin nichts Gesperrtes).
create or replace function public.cosmetic_visible(p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cosmetic_items i
                  where i.id = p_id and (i.status = 'live' or public.is_admin()));
$$;
revoke execute on function public.cosmetic_visible(text) from public, anon, authenticated;

-- ---------- Säubern ----------
-- Grundlage: card_look_clean aus 20270105120000_aussehen_aufbau_ebenen.sql. Neu allein: public.cosmetic_visible(...)
-- bei den Design-Schlüsseln und frames (frames 'none' = „Ohne Rahmen“ bleibt immer).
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
-- Grundlage: save_my_card_look aus 20270102120000_cosmetics_aussehen.sql. Neu allein (am Ende): gesperrte Teile, die
-- schon gespeichert sind, bleiben stehen, solange die Person diese Ebene nicht ändert (siehe Kopf).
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
  update public.waitlist_cards set look = v_clean where user_id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'XYNTAL_LOOK:no_card' using errcode = 'P0002'; end if;
  return public.get_my_card_look();
end;
$$;
revoke execute on function public.save_my_card_look(jsonb) from public, anon;
grant execute on function public.save_my_card_look(jsonb) to authenticated;

-- ---------- Für die Oberflächen ----------
create or replace function public.get_cosmetics_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', public.is_admin(),
    'live', coalesce((select jsonb_agg(i.id order by i.id) from public.cosmetic_items i where i.status = 'live'), '[]'::jsonb),
    'draft', case when public.is_admin()
      then coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'status', i.status) order by i.id)
                       from public.cosmetic_items i where i.status <> 'live'), '[]'::jsonb)
      else '[]'::jsonb end);
$$;
revoke execute on function public.get_cosmetics_access() from public;
grant execute on function public.get_cosmetics_access() to anon, authenticated;

-- Admin: Teile freischalten (live) oder sperren (admin_only / entwurf). Gibt die Zahl der geänderten Teile zurück.
create or replace function public.admin_set_cosmetic_status(p_ids text[], p_status text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int := 0; r record;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('entwurf', 'admin_only', 'live') then raise exception 'bad status' using errcode = '22023'; end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 200 then raise exception 'bad ids' using errcode = '22023'; end if;
  for r in select i.id, i.status from public.cosmetic_items i where i.id = any(p_ids) and i.status <> p_status for update loop
    update public.cosmetic_items set status = p_status, updated_at = now(), updated_by = auth.uid() where id = r.id;
    insert into public.cosmetic_status_log (admin_id, item_id, old_status, new_status) values (auth.uid(), r.id, r.status, p_status);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function public.admin_set_cosmetic_status(text[], text) from public, anon;
grant execute on function public.admin_set_cosmetic_status(text[], text) to authenticated;

-- ---------- Seite /store ----------
-- Der Shop liegt unter xyntal.com/store (public/store.html). Ein Wunsch-Link „store“ oder „shop“ wäre dann nicht mehr
-- erreichbar, darum gesperrt. Vorher prüfen: select handle from public.waitlist_cards where handle in ('store', 'shop');
-- Funktion wie in 20261226120000_seiten_zielgruppen_blog.sql, v_pages um 'store' und 'shop' ergänzt.
create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_pages constant text[] := array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen', 'claude-verbinden', 'abzeichen', 'vorlagen', 'templates',
      'entwickler', 'designer', 'gruender', 'blog', 'store', 'shop'];
  v_names constant text[] := array[
      'admin', 'api', 'app', 'about', 'beta', 'bestaetigt', 'blog', 'datenschutz', 'demo', 'help', 'hilfe', 'impressum',
      'karte', 'login', 'logout', 'mail', 'meine-karte', 'mitglieder', 'mitglied-werden', 'nachrichten', 'news', 'passwort-neu',
      'preise', 'pricing', 'profil', 'projekte', 'register', 'settings', 'signup', 'support', 'team', 'warteliste', 'www',
      'xyntal', 'boerse', 'community', 'events'];
begin
  if NEW.handle is not null and NEW.handle = any (v_pages) then
    raise exception 'Dieser Link gehört zu einer Seite von Xyntal. Bitte wähle einen anderen.' using errcode = '23514';
  end if;
  if NEW.handle ~ '[äöü]' and exists (select 1 from unnest(v_pages || v_names) as r(name) where public.handle_lookalike(NEW.handle, r.name)) then
    raise exception 'Dieser Link ist für Xyntal reserviert. Bitte wähle einen anderen.' using errcode = '23514';
  end if;
  return NEW;
end;
$$;
revoke all on function public.reject_page_handles() from public;

notify pgrst, 'reload schema';

commit;
