-- Kirschblüten-Set (Sakura), 08.12.2026: drei Karten-Motive, Schrift „Mincho“ und der Look in der Mitgliederliste.
--
-- • card_backgrounds(): neu 'm-sakura-yoru' (paid), 'm-sakura-washi' (free), 'm-sakura-mizu' (paid).
--   Achtung: Die Funktion wird hier vollständig neu geschrieben (enthält alles aus 20261224120000_karten_motive_2.sql,
--   das wiederum 20261218/20261220/20261221 enthält); ältere Migrationen danach nicht erneut einspielen, sonst fehlen
--   Hintergründe. Bilder: App-Server api.xyntal.de/card-motifs/sakura-yoru.webp, sakura-washi.webp, sakura-mizu.webp.
--   Gegenstück: MOTIFS in public/card-bg.js.
-- • card_look_options(): vollständig neu, wortgleich aus 20270105120000_aussehen_aufbau_ebenen.sql, neu allein
--   font 'mincho' (free) – Shippori Mincho, public/card-look.css. Gegenstück: OPTIONS in public/card-look.js.
-- • get_member_cards(): wortgleich aus 20270102120000_cosmetics_aussehen.sql (gleiche Signatur, Rechte, Felder),
--   neu allein der Inhalt von 'look' (für die Desktop-App):
--     – öffentliche Karte mit Handle (c.is_public): derselbe Look, den get_card_look(handle) öffentlich liefert
--       (card_look_clean mit card_look_allowed des Inhabers) – also nichts, was nicht ohnehin öffentlich ist;
--     – nicht öffentliche Karte: wie bisher nur deco, plate, still und nur mit Gestaltungspaket.
--   Fehlt etwas (leer), fehlt 'look' wie bisher. Die Website liest daraus weiter nur deco, plate, still (mitglieder.js).
-- • Neu für die App, nur das eigene Konto: get_my_card_look_clean() (authenticated, auth.uid()) und
--   service_get_card_look(p_uid) (nur service_role über service_caller_ok) – der bereinigte, freischalt-geprüfte
--   Look der eigenen Karte, auch wenn sie nicht öffentlich ist. '{}' ohne Karte.
--
-- Nach 20270105120000_aussehen_aufbau_ebenen.sql ausführen (bricht sonst ab). Darf mehrfach laufen.
-- Test: tests/karten_motive_sakura.sql
begin;

-- ---------- Voraussetzung ----------
do $$ begin
  if to_regprocedure('public.card_look_clean(jsonb, uuid, boolean)') is null
     or to_regprocedure('public.card_look_allowed(uuid)') is null
     or to_regprocedure('public.card_look_options()') is null
     or not (public.card_look_options() ? 'layout') then
    raise exception 'Aussehen fehlt: erst 20270105120000_aussehen_aufbau_ebenen.sql einspielen';
  end if;
end $$;

-- ---------- Hintergründe der Karte ----------
create or replace function public.card_backgrounds()
returns table (bg text, tier text) language sql immutable set search_path = '' as $$
  select v.bg, v.tier from (values
    ('none', 'free'), ('grain', 'free'), ('dusk', 'free'), ('lines', 'free'),
    ('stardust', 'paid'), ('gridlight', 'paid'), ('veil', 'paid'), ('ripple', 'paid'),
    ('aurora', 'paid'), ('holo', 'paid'), ('smoke', 'paid'), ('horizon', 'paid'), ('constellation', 'paid'),
    ('prism', 'trust4'), ('eclipse', 'trust4'), ('mythos', 'mythic'), ('bild', 'paid'),
    ('m-nebelwald', 'free'), ('m-lichtwald', 'free'), ('m-sakura', 'paid'), ('m-bluetenfeld', 'free'), ('m-skizze', 'paid'), ('m-nachtstadt', 'paid'), ('m-dachterrasse', 'free'), ('m-wueste', 'free'), ('m-ozean', 'free'), ('m-gletscher', 'paid'), ('m-nordlicht', 'paid'), ('m-berggipfel', 'free'), ('m-regenfenster', 'free'), ('m-kosmos', 'paid'), ('m-mond', 'free'), ('m-synthwave', 'paid'), ('m-cyber', 'paid'), ('m-chrom', 'trust4'), ('m-marmor', 'free'), ('m-seide', 'paid'), ('m-rauchfarben', 'paid'), ('m-tinte', 'paid'), ('m-herbst', 'free'), ('m-schnee', 'free'), ('m-kerzen', 'free'), ('m-vinyl', 'paid'), ('m-studio', 'paid'), ('m-code', 'paid'), ('m-schach', 'free'), ('m-koi', 'paid'), ('m-bambus', 'free'), ('m-lavendel', 'free'), ('m-vulkan', 'trust4'), ('m-gewitter', 'paid'), ('m-unterwasser', 'paid'), ('m-papier', 'free'), ('m-beton', 'free'), ('m-glas', 'trust4'), ('m-karten', 'paid'), ('m-sterne', 'paid'),
    ('m-x-bauplan', 'free'), ('m-x-netz', 'free'), ('m-x-werkbank', 'free'), ('m-x-gruendernacht', 'free'), ('m-x-whiteboard', 'free'), ('m-x-petrolwelle', 'free'), ('m-x-cremepapier', 'free'), ('m-x-sternbild', 'paid'), ('m-x-bruecke', 'paid'), ('m-x-isometrie', 'paid'), ('m-x-prototyp', 'paid'), ('m-x-polar', 'paid'), ('m-x-leuchtturm', 'paid'), ('m-x-origami', 'paid'), ('m-x-glasgarten', 'trust4'), ('m-x-monolith', 'trust4'), ('m-x-ursprung', 'mythic'), ('m-x-kompass', 'free'), ('m-x-aufstieg', 'free'), ('m-x-mosaik', 'paid'), ('m-b-skyline', 'free'), ('m-b-glasturm', 'free'), ('m-b-konferenz', 'free'), ('m-b-marmorbuero', 'paid'), ('m-b-chart', 'free'), ('m-b-handschlag', 'paid'), ('m-b-fueller', 'paid'), ('m-b-anzug', 'paid'), ('m-b-lobby', 'free'), ('m-b-hafen', 'paid'), ('m-b-schreibtisch', 'paid'), ('m-b-weltkarte', 'paid'), ('m-b-gold', 'trust4'), ('m-b-penthouse', 'trust4'), ('m-k-blockkette', 'free'), ('m-k-muenze', 'free'), ('m-k-mining', 'paid'), ('m-k-hologramm', 'paid'), ('m-k-kerzen', 'free'), ('m-k-ledger', 'paid'), ('m-k-defi', 'paid'), ('m-k-mond', 'paid'), ('m-k-pixel', 'free'), ('m-k-tresor', 'trust4'), ('m-k-matrix', 'paid'), ('m-k-kristall', 'paid'), ('m-k-wal', 'trust4'), ('m-k-bulle', 'paid'), ('m-k-quanten', 'mythic'), ('m-e-pakete', 'free'), ('m-e-schaufenster', 'free'), ('m-e-studio', 'free'), ('m-e-pastell', 'free'), ('m-e-warenkorb', 'paid'), ('m-e-lager', 'free'), ('m-e-unboxing', 'paid'), ('m-e-mode', 'paid'), ('m-e-sneaker', 'paid'), ('m-e-parfum', 'trust4'), ('m-e-markt', 'free'), ('m-e-versand', 'paid'), ('m-e-kaffee', 'free'), ('m-e-juwel', 'mythic'), ('m-t-terminal', 'free'), ('m-t-rechenzentrum', 'free'), ('m-t-platine', 'free'), ('m-t-ki', 'paid'), ('m-t-roboter', 'paid'), ('m-t-satellit', 'paid'), ('m-t-glasfaser', 'free'), ('m-t-chip', 'paid'), ('m-t-vr', 'paid'), ('m-t-weltraum', 'trust4'), ('m-t-drohne', 'free'), ('m-t-labor', 'paid'), ('m-c-farbspritzer', 'free'), ('m-c-atelier', 'free'), ('m-c-typo', 'paid'), ('m-c-kamera', 'paid'), ('m-c-tinte', 'free'), ('m-c-neonschild', 'paid'), ('m-c-ton', 'free'), ('m-c-holo', 'paid'), ('m-c-bauhaus', 'paid'), ('m-c-musik', 'trust4'), ('m-l-kaffeepause', 'free'), ('m-l-coworking', 'free'), ('m-l-homeoffice', 'free'), ('m-l-zugfenster', 'free'), ('m-l-strand', 'paid'), ('m-l-joggen', 'free'), ('m-l-pitch', 'paid'), ('m-l-notizbuch', 'free'), ('m-l-dachgarten', 'paid'), ('m-l-nachtschicht', 'paid'), ('m-l-bergsee', 'free'), ('m-l-wuestenstrasse', 'free'), ('m-l-bibliothek', 'trust4'), ('m-l-polarnacht', 'paid'), ('m-l-zen', 'free'),
    ('m-sakura-yoru', 'paid'), ('m-sakura-washi', 'free'), ('m-sakura-mizu', 'paid')
  ) as v(bg, tier);
$$;
revoke execute on function public.card_backgrounds() from public;
grant execute on function public.card_backgrounds() to anon, authenticated;

-- ---------- Werte und Stufen des Aussehens ----------
-- (Gegenstück: OPTIONS in public/card-look.js)
create or replace function public.card_look_options()
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'font',   jsonb_build_object('sans', 'free', 'serif', 'free', 'display', 'pack', 'mono', 'pack', 'rounded', 'pack', 'mincho', 'free'),
    'fx',     jsonb_build_object('none', 'free', 'gradient', 'pack', 'shimmer', 'pack', 'glow', 'pack', 'type', 'pack'),
    'avatar', jsonb_build_object('circle', 'free', 'rounded', 'free', 'square', 'free', 'hexagon', 'pack', 'blob', 'pack', 'star', 'pack'),
    'cursor', jsonb_build_object('default', 'free', 'dot', 'pack', 'ring', 'pack', 'glow', 'pack'),
    'layout', jsonb_build_object('standard', 'free', 'karte', 'pack', 'portfolio', 'pack', 'magazin', 'pack', 'buehne', 'pack'),
    'overlay', jsonb_build_object('none', 'free', 'snow', 'pack', 'stardust', 'pack', 'grain', 'pack', 'rain', 'pack',
                                  'fireflies', 'pack', 'scanlines', 'pack'));
$$;
grant execute on function public.card_look_options() to anon, authenticated, service_role;

-- ---------- Mitgliederliste ----------
-- Grundlage: get_member_cards() aus 20270102120000_cosmetics_aussehen.sql. Neu allein: Inhalt von 'look' (siehe Kopf).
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
  cross join lateral (select public.card_look_allowed(c.user_id) as ok) a
  cross join lateral (
    select case
      -- öffentlich abrufbar wie get_card_look(handle): gleicher bereinigter Look
      when c.is_public and c.handle is not null then public.card_look_clean(c.look, c.user_id, a.ok)
      -- sonst wie bisher: nur deco, plate, still und nur mit Gestaltungspaket
      when a.ok then
        (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
           from jsonb_each(public.card_look_clean(c.look, c.user_id, true)) e
          where e.key in ('deco', 'plate', 'still')) end as look
  ) lk
  where p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(c.user_id);
$$;
revoke execute on function public.get_member_cards() from public;
grant execute on function public.get_member_cards() to anon, authenticated;

-- ---------- Eigener Look für die App (auch nicht öffentliche Karte) ----------
-- Bereinigt und freischalt-geprüft wie get_card_look, aber für genau das eigene Konto (auth.uid()).
create or replace function public.get_my_card_look_clean()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_look jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select c.look into v_look from public.waitlist_cards c where c.user_id = v_uid order by c.handle nulls last limit 1;
  return public.card_look_clean(coalesce(v_look, '{}'::jsonb), v_uid, public.card_look_allowed(v_uid));
end;
$$;
revoke execute on function public.get_my_card_look_clean() from public, anon;
grant execute on function public.get_my_card_look_clean() to authenticated;

-- Dasselbe für den App-Server mit Service-Role für genau einen Nutzer (p_uid aus der geprüften Sitzung des Servers)
create or replace function public.service_get_card_look(p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_look jsonb;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then return '{}'::jsonb; end if;
  select c.look into v_look from public.waitlist_cards c where c.user_id = p_uid order by c.handle nulls last limit 1;
  return public.card_look_clean(coalesce(v_look, '{}'::jsonb), p_uid, public.card_look_allowed(p_uid));
end;
$$;
revoke execute on function public.service_get_card_look(uuid) from public, anon, authenticated;
grant execute on function public.service_get_card_look(uuid) to service_role;

notify pgrst, 'reload schema';

commit;
