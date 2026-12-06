-- Vorlagen für Xyntal-Karten: Galerie unter xyntal.com/vorlagen mit offiziellen Xyntal-Designs und Vorlagen von Mitgliedern,
-- dazu animierte Kartenhintergründe (design.bg).
--
-- Eine Vorlage ist nur das Aussehen einer Karte, nie die Person: aus waitlist_cards.design werden genau diese Schlüssel
-- übernommen: theme, c1, c2, surface, shape, layout (Farben, Form, Anordnung), banner (ohne „image“: ein eigenes Bild
-- oder Video wird nie geteilt und wird zu „theme“), effect, fx, still (Effekt), bg (Hintergrund). Nicht übernommen:
-- order/off (Reihenfolge der eigenen Felder), extras, Name, Bild, Links.
--
-- • card_backgrounds(): die einzige Liste der Hintergründe mit ihrer Stufe.
--     'free'   none, grain, dusk                    – für alle
--     'paid'   stardust, gridlight, veil, ripple     – Paid (profiles.is_premium) oder Vertrauensstufe Vorbild
--     'trust4' prism                                 – Vertrauensstufe Vorbild (member_trust.level = 4)
--     'mythic' mythos                                – mindestens ein mythisches Abzeichen (member_badges.tier = 5)
--   Admins (profiles.is_admin) haben alle. Abgelehnte oder gesperrte Konten nur 'free'.
--   member_trust / member_badges kommen aus 20261217120000_abzeichen_bestenlisten.sql. Fehlen die Tabellen (Migration
--   noch nicht eingespielt), bleiben 'trust4' und 'mythic' gesperrt; die Funktion liest sie dynamisch.
-- • private.card_unlocks(uuid) → { "effects": [...], "bgs": [...], "premium": bool } – Effekte aus
--   private.card_effects_state (20261210120000_karten_effekte.sql), Hintergründe wie oben. Nur intern.
-- • RPC my_card_backgrounds() → [ids] – freigeschaltete Hintergründe des eigenen Kontos (Karten-Editor).
-- • Trigger waitlist_cards_bg_guard (BEFORE INSERT/UPDATE OF design), dieselbe Art wie der Effekt-Wächter:
--   Fehlt bg beim UPDATE im neuen design (z. B. die Desktop-App, server/src/supabase/ownCard.ts), wird der alte Wert
--   übernommen (nicht über 1000 Bytes). Unbekannter Wert → 'none'. Ein GEÄNDERTER Hintergrund, der für den Besitzer
--   nicht freigeschaltet ist, wird still auf den bisherigen zurückgesetzt (Insert: 'none'). Ein gespeicherter bleibt
--   bei anderen Änderungen stehen, auch wenn die Freischaltung später wegfällt (wie Effekte).
-- • card_templates: Vorlagen. owner_id leer = offiziell (nur diese Datei und Admins legen sie an).
--   status: 'published' (in der Galerie) · 'hidden' (ausgeblendet: ab 3 Meldungen automatisch oder vom Admin) ·
--   'removed' (vom Admin entfernt). Vorlagen gesperrter, abgelehnter oder nicht mehr aktiver Konten zeigt die Galerie nicht.
-- • card_template_likes, card_template_uses (eine Nutzung je Konto und Vorlage), card_template_reports.
--   Keine Policies, kein Tabellenrecht für anon/authenticated: nur über die Funktionen unten.
--
-- RPCs (Rückgabe jsonb; eine Vorlage hat immer diese Form):
--   { "id", "slug", "name", "description", "tags": [..], "design": {..}, "official": bool,
--     "creator": { "handle", "name" } | null, "uses", "likes", "liked": bool, "mine": bool,
--     "requires": ["profile"|"invite"|"paid"|"trust4"|"mythic", ...], "locked": [Teile, die das Konto nicht hat],
--     "status" (nur bei eigenen), "created_at" }
--   Teile: 'colors' (theme, c1, c2, surface) · 'banner' · 'bg' · 'effect' (effect, fx, still) · 'shape' (shape, layout).
--   locked: für Gäste jeder Teil mit einer Stufe außer 'free'; für Mitglieder die Teile, die sie (noch) nicht haben.
-- • list_card_templates(query, source, access, tag, sort, limit, offset) – anon + authenticated.
--     source 'all'|'official'|'community' · access 'all'|'free' (requires leer)|'unlock' (requires nicht leer) ·
--     tag eine Kategorie oder null · sort 'popular' (uses + 2 × likes) | 'new' · limit 1–48 · offset ≥ 0
--     → { "total": int, "items": [Vorlage, ...] }
-- • get_card_template(slug) – anon + authenticated, nur veröffentlichte (oder eigene) → Vorlage | null
-- • my_card_templates() – eigene Vorlagen mit status → [Vorlage, ...]
-- • share_card_template(name, description, tags) – teilt das Aussehen der EIGENEN gespeicherten Karte.
--     Nur aktive Mitglieder (private.member_active) mit Wunsch-Link, mfa_ok(); Name 2–40, Beschreibung bis 160 Zeichen,
--     bis 3 Kategorien aus card_template_tags(); Inhaltsfilter content_problem über Name und Beschreibung
--     (Fehler 'XYNTAL_MODERATION:<grund>' wie share_page_template); höchstens 10 eigene (nicht entfernte) Vorlagen und 3 je
--     24 Stunden (54000). Sofort veröffentlicht. → Vorlage
-- • update_my_card_template(id, name, description, tags) – Texte ändern, gleiche Regeln. → Vorlage
-- • delete_my_card_template(id) → boolean
-- • like_card_template(id) – umschalten, nicht für eigene → { "liked", "likes" }
-- • report_card_template(id, reason) – reason 'inappropriate'|'spam'|'copy'|'other'; eine Meldung je Konto, höchstens 20
--     je 24 Stunden, offizielle und eigene nicht meldbar. Ab 3 Meldungen verschiedener Konten seit der letzten
--     Admin-Prüfung → status 'hidden'. → { "reported": true }
-- • apply_card_template(id, parts) – übernimmt Teile (null = alle) in das design der eigenen Karte; mfa_ok().
--     Gesperrte Teile werden nicht geschrieben. Zählt die Nutzung einmal je Konto.
--     → { "applied": [Teile], "skipped": [Teile], "design": {..} }
-- • admin_card_template_reports() – Vorlagen mit Meldungen seit der letzten Prüfung oder status 'hidden' (nur is_admin()).
-- • admin_set_card_template_status(id, status) – 'published' setzt die Prüfung auf jetzt (alte Meldungen zählen nicht
--     mehr), 'hidden'/'removed' blenden aus (nur is_admin()).
--
-- Nach 20261210120000_karten_effekte.sql und 20261208120000_ohne_freischaltung.sql; 20261217120000_abzeichen_bestenlisten.sql
-- ist optional. Läuft als Transaktion, darf mehrfach laufen. Erst einspielen, wenn die Website die Galerie hat.
begin;

-- ---------- 1) Sicherheitsnetz ----------
do $$ begin
  if to_regprocedure('public.card_effects()') is null
     or to_regprocedure('private.card_effects_state(uuid)') is null
     or to_regprocedure('private.member_active(uuid)') is null
     or to_regprocedure('public.ban_active(boolean, timestamp with time zone)') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.mfa_ok()') is null
     or to_regprocedure('public.handle_lookalike(text, text)') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'waitlist_cards' and column_name = 'design') then
    raise exception 'Voraussetzungen fehlen: erst 20261215120000_wunsch_links_umlaute.sql, 20261208120000_ohne_freischaltung.sql und 20261210120000_karten_effekte.sql einspielen, dann diese Datei.';
  end if;
end $$;

-- ---------- 2) Listen (einzige Stelle) ----------
create or replace function public.card_backgrounds()
returns table (bg text, tier text) language sql immutable set search_path = '' as $$
  select v.bg, v.tier from (values
    ('none', 'free'), ('grain', 'free'), ('dusk', 'free'), ('lines', 'free'),
    ('stardust', 'paid'), ('gridlight', 'paid'), ('veil', 'paid'), ('ripple', 'paid'),
    ('aurora', 'paid'), ('holo', 'paid'), ('smoke', 'paid'), ('horizon', 'paid'), ('constellation', 'paid'),
    ('prism', 'trust4'), ('eclipse', 'trust4'), ('mythos', 'mythic')
  ) as v(bg, tier);
$$;
revoke execute on function public.card_backgrounds() from public;
grant execute on function public.card_backgrounds() to anon, authenticated;

create or replace function public.card_template_tags()
returns setof text language sql immutable set search_path = '' as $$
  select unnest(array['minimal', 'dark', 'light', 'colorful', 'animated', 'tech', 'creative']);
$$;
revoke execute on function public.card_template_tags() from public;
grant execute on function public.card_template_tags() to anon, authenticated;

-- Banner, die Paid brauchen (wie public/banners.js); 'image' wird in Vorlagen nie geteilt.
create or replace function private.card_paid_banners()
returns text[] language sql immutable set search_path = '' as $$ select array['flow', 'stars', 'pulse', 'scan', 'image'] $$;
revoke execute on function private.card_paid_banners() from public;

-- ---------- 3) Freischaltungen eines Kontos ----------
create or replace function private.card_unlocks(p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p         public.profiles%rowtype;
  v_effects jsonb;
  v_trust   integer := 0;
  v_mythic  boolean := false;
  v_tiers   text[] := array['free'];
begin
  select * into p from public.profiles where id = p_uid;
  if p_uid is null or not found or p.status = 'rejected' or public.ban_active(p.banned, p.banned_until) then
    return jsonb_build_object('effects', '["none","tilt"]'::jsonb,
      'bgs', (select jsonb_agg(b.bg) from public.card_backgrounds() b where b.tier = 'free'), 'premium', false);
  end if;
  v_effects := coalesce(private.card_effects_state(p_uid) -> 'unlocked', '["none","tilt"]'::jsonb);
  if to_regclass('public.member_trust') is not null then
    execute 'select coalesce(max(level), 0) from public.member_trust where user_id = $1' into v_trust using p_uid;
  end if;
  if to_regclass('public.member_badges') is not null then
    execute 'select exists (select 1 from public.member_badges where user_id = $1 and tier = 5)' into v_mythic using p_uid;
  end if;
  if coalesce(p.is_premium, false) or v_trust >= 4 or coalesce(p.is_admin, false) then v_tiers := v_tiers || 'paid'::text; end if;
  if v_trust >= 4 or coalesce(p.is_admin, false) then v_tiers := v_tiers || 'trust4'::text; end if;
  if v_mythic or coalesce(p.is_admin, false) then v_tiers := v_tiers || 'mythic'::text; end if;
  return jsonb_build_object('effects', v_effects,
    'bgs', (select jsonb_agg(b.bg) from public.card_backgrounds() b where b.tier = any (v_tiers)),
    'premium', coalesce(p.is_premium, false));
end;
$$;
revoke execute on function private.card_unlocks(uuid) from public;

-- Für den Karten-Editor: welche Hintergründe hat das eigene Konto? → ["none","grain",...]
create or replace function public.my_card_backgrounds()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then '[]'::jsonb else private.card_unlocks(auth.uid()) -> 'bgs' end;
$$;
revoke execute on function public.my_card_backgrounds() from public, anon;
grant execute on function public.my_card_backgrounds() to authenticated;

-- ---------- 4) Wächter für design.bg ----------
create or replace function private.guard_card_bg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old  text := 'none';
  v_new  text;
  v_next jsonb;
begin
  if new.design is null or jsonb_typeof(new.design) <> 'object' then return new; end if;
  if tg_op = 'UPDATE' and old.design is not null and jsonb_typeof(old.design) = 'object' and old.design ? 'bg' then
    v_old := case when exists (select 1 from public.card_backgrounds() b where b.bg = old.design ->> 'bg')
                  then old.design ->> 'bg' else 'none' end;
    if not (new.design ? 'bg') then
      v_next := new.design || jsonb_build_object('bg', old.design -> 'bg');
      if octet_length(v_next::text) <= 1000 then new.design := v_next; end if;
      return new;
    end if;
  end if;
  if not (new.design ? 'bg') then return new; end if;

  v_new := case when jsonb_typeof(new.design -> 'bg') = 'string'
                 and exists (select 1 from public.card_backgrounds() b where b.bg = new.design ->> 'bg')
                then new.design ->> 'bg' else 'none' end;
  if v_new <> v_old and v_new <> 'none'
     and not ((private.card_unlocks(new.user_id) -> 'bgs') ? v_new) then
    v_new := v_old;
  end if;
  new.design := jsonb_set(new.design, '{bg}', to_jsonb(v_new));
  return new;
end;
$$;
revoke execute on function private.guard_card_bg() from public;

drop trigger if exists waitlist_cards_bg_guard on public.waitlist_cards;
create trigger waitlist_cards_bg_guard
  before insert or update of design on public.waitlist_cards
  for each row execute function private.guard_card_bg();

-- ---------- 5) Tabellen ----------
create table if not exists public.card_templates (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  owner_id    uuid references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 2 and 40),
  description text not null default '' check (char_length(description) <= 160),
  tags        text[] not null default '{}' check (cardinality(tags) <= 3),
  design      jsonb not null check (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 1000),
  status      text not null default 'published' check (status in ('published', 'hidden', 'removed')),
  uses        integer not null default 0,
  likes       integer not null default 0,
  reviewed_at timestamptz,
  pin         integer not null default 0,   -- Reihenfolge der offiziellen Vorlagen bei Gleichstand (höher = weiter vorn)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists card_templates_owner_idx on public.card_templates (owner_id, created_at desc);
create index if not exists card_templates_list_idx on public.card_templates (status, created_at desc);
alter table public.card_templates add column if not exists pin integer not null default 0;
alter table public.card_templates enable row level security;
revoke all on public.card_templates from anon, authenticated;

create table if not exists public.card_template_likes (
  template_id uuid not null references public.card_templates (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (template_id, user_id)
);
alter table public.card_template_likes enable row level security;
revoke all on public.card_template_likes from anon, authenticated;

create table if not exists public.card_template_uses (
  template_id uuid not null references public.card_templates (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (template_id, user_id)
);
alter table public.card_template_uses enable row level security;
revoke all on public.card_template_uses from anon, authenticated;

create table if not exists public.card_template_reports (
  template_id uuid not null references public.card_templates (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (reason in ('inappropriate', 'spam', 'copy', 'other')),
  created_at  timestamptz not null default now(),
  primary key (template_id, user_id)
);
create index if not exists card_template_reports_user_idx on public.card_template_reports (user_id, created_at desc);
alter table public.card_template_reports enable row level security;
revoke all on public.card_template_reports from anon, authenticated;

-- ---------- 6) Helfer ----------
-- Aussehen einer Karte → Vorlagen-Design: nur bekannte Schlüssel, nur gültige Werte.
create or replace function private.card_template_design(p jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  d      jsonb := case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end;
  v_out  jsonb;
  v_hex  text := '^#[0-9A-Fa-f]{6}$';
  v_eff  text;
  v_ban  text;
begin
  if d ->> 'theme' = 'custom' and coalesce(d ->> 'c1', '') ~ v_hex and coalesce(d ->> 'c2', '') ~ v_hex then
    v_out := jsonb_build_object('theme', 'custom', 'c1', d ->> 'c1', 'c2', d ->> 'c2');
  else
    v_out := jsonb_build_object('theme', case when d ->> 'theme' in ('aurora', 'sunset', 'ocean', 'mono') then d ->> 'theme' else 'aurora' end);
  end if;
  v_out := v_out || jsonb_build_object(
    'surface', case when d ->> 'surface' = 'light' then 'light' else 'dark' end,
    'shape', case when d ->> 'shape' = 'rounded' then 'rounded' else 'circle' end,
    'layout', case when d ->> 'layout' = 'center' then 'center' else 'left' end);
  -- Effekt: wie xcard.js – Altdaten ohne effect: fx soft/strong ⇒ tilt
  if d ? 'effect' then
    v_eff := case when exists (select 1 from public.card_effects() e where e.effect = d ->> 'effect') then d ->> 'effect' else 'none' end;
  elsif d ->> 'fx' in ('soft', 'strong') then v_eff := 'tilt';
  else v_eff := 'none';
  end if;
  v_out := v_out || jsonb_build_object('effect', v_eff, 'fx', case when d ->> 'fx' = 'strong' then 'strong' else 'soft' end);
  if d -> 'still' = 'true'::jsonb then v_out := v_out || '{"still": true}'::jsonb; end if;
  v_ban := coalesce(d ->> 'banner', 'theme');
  if v_ban not in ('theme', 'mesh', 'grid', 'dots', 'waves', 'stripes', 'glow', 'solid', 'flow', 'stars', 'pulse', 'scan')
    then v_ban := 'theme'; end if;
  v_out := v_out || jsonb_build_object('banner', v_ban,
    'bg', case when exists (select 1 from public.card_backgrounds() b where b.bg = d ->> 'bg') then d ->> 'bg' else 'none' end);
  return v_out;
end;
$$;
revoke execute on function private.card_template_design(jsonb) from public;

-- Welche Stufe braucht jeder Teil? → { "colors": "free", "banner": "paid"|"free", "bg": tier, "effect": tier, "shape": "free" }
create or replace function private.card_template_part_tiers(p_design jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'colors', 'free', 'shape', 'free',
    'banner', case when (p_design ->> 'banner') = any (private.card_paid_banners()) then 'paid' else 'free' end,
    'bg', coalesce((select b.tier from public.card_backgrounds() b where b.bg = p_design ->> 'bg'), 'free'),
    'effect', coalesce((select e.tier from public.card_effects() e where e.effect = p_design ->> 'effect'), 'free'));
$$;
revoke execute on function private.card_template_part_tiers(jsonb) from public;

-- Teile, die ein Konto (null = Gast) nicht übernehmen kann.
create or replace function private.card_template_locked(p_design jsonb, p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  t jsonb := private.card_template_part_tiers(p_design);
  u jsonb;
  v_out text[] := '{}';
begin
  if p_uid is null then
    return coalesce((select jsonb_agg(k order by k) from jsonb_each_text(t) as x(k, v) where v <> 'free'), '[]'::jsonb);
  end if;
  u := private.card_unlocks(p_uid);
  if t ->> 'banner' = 'paid' and not coalesce((u ->> 'premium')::boolean, false) then v_out := v_out || 'banner'::text; end if;
  if not ((u -> 'bgs') ? (p_design ->> 'bg')) then v_out := v_out || 'bg'::text; end if;
  if not ((u -> 'effects') ? (p_design ->> 'effect')) then v_out := v_out || 'effect'::text; end if;
  return to_jsonb(v_out);
end;
$$;
revoke execute on function private.card_template_locked(jsonb, uuid) from public;

-- Darf die Galerie eine Vorlage zeigen? (offiziell immer; sonst nur aktive, nicht gesperrte Besitzer)
create or replace function private.card_template_visible(t public.card_templates)
returns boolean language sql stable security definer set search_path = '' as $$
  select t.status = 'published' and (t.owner_id is null or private.member_active(t.owner_id));
$$;
revoke execute on function private.card_template_visible(public.card_templates) from public;

-- Eine Vorlage als jsonb für ein Konto (null = Gast).
create or replace function private.card_template_json(t public.card_templates, p_uid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'tags', to_jsonb(t.tags),
    'design', t.design, 'official', t.owner_id is null,
    'creator', (select jsonb_build_object('handle', c.handle, 'name', c.name)
                  from public.waitlist_cards c
                 where t.owner_id is not null and c.user_id = t.owner_id and c.is_public and coalesce(c.handle, '') <> ''
                 order by c.created_at limit 1),
    'uses', t.uses, 'likes', t.likes,
    'liked', p_uid is not null and exists (select 1 from public.card_template_likes l where l.template_id = t.id and l.user_id = p_uid),
    'mine', p_uid is not null and t.owner_id = p_uid,
    'requires', coalesce((select jsonb_agg(distinct v) from jsonb_each_text(private.card_template_part_tiers(t.design)) x(k, v)
                           where v <> 'free'), '[]'::jsonb),
    'locked', private.card_template_locked(t.design, p_uid),
    'created_at', t.created_at)
  || case when p_uid is not null and t.owner_id = p_uid then jsonb_build_object('status', t.status) else '{}'::jsonb end;
$$;
revoke execute on function private.card_template_json(public.card_templates, uuid) from public;

-- Kurzname aus dem Namen: klein, Umlaute ausgeschrieben, nur a–z 0–9 und Bindestriche, mit Zufallsendung.
create or replace function private.card_template_slug(p_name text)
returns text language sql volatile set search_path = '' as $$
  select coalesce(nullif(left(btrim(regexp_replace(
           replace(replace(replace(replace(lower(p_name), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
           '[^a-z0-9]+', '-', 'g'), '-'), 32), ''), 'vorlage')
         || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
$$;
revoke execute on function private.card_template_slug(text) from public;

-- Name, Beschreibung, Kategorien prüfen (Exception bei Fehler); liefert die bereinigten Kategorien.
create or replace function private.card_template_check_text(p_name text, p_description text, p_tags text[])
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  v_tags   text[];
  v_reason text;
begin
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'invalid template name' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_description, ''))) > 160 then raise exception 'description too long' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_tags from unnest(coalesce(p_tags, '{}')) x where x in (select public.card_template_tags());
  if cardinality(v_tags) <> (select count(distinct x) from unnest(coalesce(p_tags, '{}')) x) or cardinality(v_tags) > 3 then
    raise exception 'invalid tags' using errcode = '22023';
  end if;
  if to_regprocedure('public.content_problem(text)') is not null then
    execute 'select coalesce(public.content_problem($1), public.content_problem($2))' into v_reason using btrim(p_name), btrim(coalesce(p_description, ''));
    if v_reason is not null then raise exception 'XYNTAL_MODERATION:%', v_reason using errcode = 'P0001'; end if;
  end if;
  return v_tags;
end;
$$;
revoke execute on function private.card_template_check_text(text, text, text[]) from public;

-- ---------- 7) Lesen ----------
create or replace function public.list_card_templates(
  p_query text default null, p_source text default 'all', p_access text default 'all', p_tag text default null,
  p_sort text default 'popular', p_limit integer default 24, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_q     text := nullif(btrim(coalesce(p_query, '')), '');
  v_lim   integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_off   integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
  v_items jsonb;
begin
  if coalesce(p_source, 'all') not in ('all', 'official', 'community') or coalesce(p_access, 'all') not in ('all', 'free', 'unlock')
     or coalesce(p_sort, 'popular') not in ('popular', 'new') then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
  if v_q is not null then v_q := '%' || replace(replace(replace(left(v_q, 60), '\', '\\'), '%', '\%'), '_', '\_') || '%'; end if;

  with f as (
    select t.id, t.uses, t.likes, t.pin, t.created_at,
           (select count(*) from jsonb_each_text(private.card_template_part_tiers(t.design)) x(k, v) where v <> 'free') as n_req
      from public.card_templates t
     where private.card_template_visible(t)
       and (coalesce(p_source, 'all') = 'all' or (p_source = 'official') = (t.owner_id is null))
       and (p_tag is null or p_tag = any (t.tags))
       and (v_q is null or t.name ilike v_q or t.description ilike v_q
            or exists (select 1 from public.waitlist_cards c where c.user_id = t.owner_id and c.is_public and c.handle ilike v_q))
  ), g as (
    select f.*, case when coalesce(p_sort, 'popular') = 'popular' then f.uses + 2 * f.likes else 0 end as rk,
           case when coalesce(p_sort, 'popular') = 'popular' then f.pin else 0 end as pk
      from f where coalesce(p_access, 'all') = 'all' or (p_access = 'free') = (f.n_req = 0)
  ), page as (
    select g.id, row_number() over (order by g.rk desc, g.pk desc, g.created_at desc, g.id) as pos
      from g order by g.rk desc, g.pk desc, g.created_at desc, g.id limit v_lim offset v_off
  )
  select (select count(*) from g),
         coalesce((select jsonb_agg(private.card_template_json(t, v_uid) order by page.pos)
                     from page join public.card_templates t on t.id = page.id), '[]'::jsonb)
    into v_total, v_items;
  return jsonb_build_object('total', v_total, 'items', v_items);
end;
$$;
revoke execute on function public.list_card_templates(text, text, text, text, text, integer, integer) from public;
grant execute on function public.list_card_templates(text, text, text, text, text, integer, integer) to anon, authenticated;

create or replace function public.get_card_template(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.card_template_json(t, auth.uid())
    from public.card_templates t
   where t.slug = lower(btrim(coalesce(p_slug, '')))
     and (private.card_template_visible(t) or (auth.uid() is not null and t.owner_id = auth.uid() and t.status <> 'removed'));
$$;
revoke execute on function public.get_card_template(text) from public;
grant execute on function public.get_card_template(text) to anon, authenticated;

create or replace function public.my_card_templates()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.card_template_json(t, auth.uid()) order by t.created_at desc), '[]'::jsonb)
    from public.card_templates t
   where auth.uid() is not null and t.owner_id = auth.uid() and t.status <> 'removed';
$$;
revoke execute on function public.my_card_templates() from public, anon;
grant execute on function public.my_card_templates() to authenticated;

-- ---------- 8) Teilen, ändern, löschen ----------
create or replace function public.share_card_template(p_name text, p_description text default '', p_tags text[] default '{}')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_tags   text[];
  v_design jsonb;
  v_row    public.card_templates;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'mfa required' using errcode = '42501'; end if;
  if not private.member_active(v_uid) then raise exception 'account not active' using errcode = '42501'; end if;
  select c.design into v_design from public.waitlist_cards c
   where c.user_id = v_uid and coalesce(c.handle, '') <> '' order by c.created_at limit 1;
  if not found then raise exception 'card with handle required' using errcode = 'P0002'; end if;
  v_tags := private.card_template_check_text(p_name, p_description, p_tags);
  perform pg_advisory_xact_lock(hashtextextended('card_templates:' || v_uid::text, 0));
  if (select count(*) from public.card_templates where owner_id = v_uid and status <> 'removed') >= 10 then
    raise exception 'template limit reached' using errcode = '54000';
  end if;
  if (select count(*) from public.card_templates where owner_id = v_uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'template daily limit reached' using errcode = '54000';
  end if;
  insert into public.card_templates (slug, owner_id, name, description, tags, design)
  values (private.card_template_slug(p_name), v_uid, btrim(p_name), btrim(coalesce(p_description, '')), v_tags,
          private.card_template_design(v_design))
  returning * into v_row;
  return private.card_template_json(v_row, v_uid);
end;
$$;
revoke execute on function public.share_card_template(text, text, text[]) from public, anon;
grant execute on function public.share_card_template(text, text, text[]) to authenticated;

create or replace function public.update_my_card_template(p_id uuid, p_name text, p_description text default '', p_tags text[] default '{}')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_tags text[];
  v_row  public.card_templates;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'mfa required' using errcode = '42501'; end if;
  v_tags := private.card_template_check_text(p_name, p_description, p_tags);
  update public.card_templates
     set name = btrim(p_name), description = btrim(coalesce(p_description, '')), tags = v_tags, updated_at = now()
   where id = p_id and owner_id = v_uid and status <> 'removed'
  returning * into v_row;
  if not found then raise exception 'template not found' using errcode = 'P0002'; end if;
  return private.card_template_json(v_row, v_uid);
end;
$$;
revoke execute on function public.update_my_card_template(uuid, text, text, text[]) from public, anon;
grant execute on function public.update_my_card_template(uuid, text, text, text[]) to authenticated;

create or replace function public.delete_my_card_template(p_id uuid)
returns boolean language sql volatile security definer set search_path = '' as $$
  with d as (delete from public.card_templates t where t.id = p_id and t.owner_id = auth.uid() and auth.uid() is not null returning 1)
  select exists (select 1 from d);
$$;
revoke execute on function public.delete_my_card_template(uuid) from public, anon;
grant execute on function public.delete_my_card_template(uuid) to authenticated;

-- ---------- 9) Gefällt mir, Melden ----------
create or replace function public.like_card_template(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_t     public.card_templates;
  v_liked boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not private.member_active(v_uid) then raise exception 'account not active' using errcode = '42501'; end if;
  select * into v_t from public.card_templates where id = p_id for update;
  if not found or not private.card_template_visible(v_t) then raise exception 'template not found' using errcode = 'P0002'; end if;
  if v_t.owner_id = v_uid then raise exception 'own template' using errcode = '22023'; end if;
  delete from public.card_template_likes where template_id = p_id and user_id = v_uid;
  if found then
    v_liked := false;
  else
    insert into public.card_template_likes (template_id, user_id) values (p_id, v_uid);
    v_liked := true;
  end if;
  update public.card_templates
     set likes = (select count(*) from public.card_template_likes where template_id = p_id)
   where id = p_id returning * into v_t;
  return jsonb_build_object('liked', v_liked, 'likes', v_t.likes);
end;
$$;
revoke execute on function public.like_card_template(uuid) from public, anon;
grant execute on function public.like_card_template(uuid) to authenticated;

create or replace function public.report_card_template(p_id uuid, p_reason text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_t   public.card_templates;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not private.member_active(v_uid) then raise exception 'account not active' using errcode = '42501'; end if;
  if coalesce(p_reason, '') not in ('inappropriate', 'spam', 'copy', 'other') then raise exception 'invalid reason' using errcode = '22023'; end if;
  select * into v_t from public.card_templates where id = p_id for update;
  if not found or not private.card_template_visible(v_t) then raise exception 'template not found' using errcode = 'P0002'; end if;
  if v_t.owner_id is null or v_t.owner_id = v_uid then raise exception 'template not reportable' using errcode = '22023'; end if;
  if (select count(*) from public.card_template_reports where user_id = v_uid and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'report limit reached' using errcode = '54000';
  end if;
  insert into public.card_template_reports (template_id, user_id, reason) values (p_id, v_uid, p_reason)
  on conflict (template_id, user_id) do nothing;
  if (select count(*) from public.card_template_reports r
       where r.template_id = p_id and (v_t.reviewed_at is null or r.created_at > v_t.reviewed_at)) >= 3 then
    update public.card_templates set status = 'hidden', updated_at = now() where id = p_id;
  end if;
  return jsonb_build_object('reported', true);
end;
$$;
revoke execute on function public.report_card_template(uuid, text) from public, anon;
grant execute on function public.report_card_template(uuid, text) to authenticated;

-- ---------- 10) Übernehmen ----------
create or replace function public.apply_card_template(p_id uuid, p_parts text[] default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_t       public.card_templates;
  v_all     text[] := array['colors', 'banner', 'bg', 'effect', 'shape'];
  v_parts   text[];
  v_locked  jsonb;
  v_apply   text[] := '{}';
  v_skip    text[] := '{}';
  v_part    text;
  v_card    uuid;
  v_design  jsonb;
  d         jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'mfa required' using errcode = '42501'; end if;
  select * into v_t from public.card_templates where id = p_id;
  if not found or not (private.card_template_visible(v_t) or (v_t.owner_id = v_uid and v_t.status <> 'removed')) then
    raise exception 'template not found' using errcode = 'P0002';
  end if;
  if p_parts is null then v_parts := v_all;
  else
    select coalesce(array_agg(distinct x), '{}') into v_parts from unnest(p_parts) x;
    if cardinality(v_parts) = 0 or not (v_parts <@ v_all) then raise exception 'invalid parts' using errcode = '22023'; end if;
  end if;
  select c.id, c.design into v_card, v_design from public.waitlist_cards c
   where c.user_id = v_uid order by c.created_at limit 1 for update;
  if not found then raise exception 'card required' using errcode = 'P0002'; end if;

  d := v_t.design;
  v_locked := private.card_template_locked(d, v_uid);
  v_design := case when jsonb_typeof(v_design) = 'object' then v_design else '{}'::jsonb end;
  foreach v_part in array v_parts loop
    if v_locked ? v_part then v_skip := v_skip || v_part; continue; end if;
    v_apply := v_apply || v_part;
    case v_part
      when 'colors' then
        v_design := (v_design - 'theme' - 'c1' - 'c2' - 'surface')
                    || jsonb_strip_nulls(jsonb_build_object('theme', d -> 'theme', 'c1', d -> 'c1', 'c2', d -> 'c2', 'surface', d -> 'surface'));
      when 'banner' then v_design := v_design || jsonb_build_object('banner', d -> 'banner');
      when 'bg' then v_design := v_design || jsonb_build_object('bg', d -> 'bg');
      when 'effect' then
        v_design := (v_design - 'effect' - 'fx' - 'still')
                    || jsonb_strip_nulls(jsonb_build_object('effect', d -> 'effect', 'fx', d -> 'fx', 'still', d -> 'still'));
      when 'shape' then v_design := v_design || jsonb_build_object('shape', d -> 'shape', 'layout', d -> 'layout');
    end case;
  end loop;

  if cardinality(v_apply) > 0 then
    if octet_length(v_design::text) > 1000 then raise exception 'design too large' using errcode = '22023'; end if;
    update public.waitlist_cards set design = v_design where id = v_card returning design into v_design;
    insert into public.card_template_uses (template_id, user_id) values (p_id, v_uid) on conflict do nothing;
    if found and (v_t.owner_id is null or v_t.owner_id <> v_uid) then
      update public.card_templates set uses = uses + 1 where id = p_id;
    end if;
  end if;
  return jsonb_build_object('applied', to_jsonb(v_apply), 'skipped', to_jsonb(v_skip), 'design', v_design);
end;
$$;
revoke execute on function public.apply_card_template(uuid, text[]) from public, anon;
grant execute on function public.apply_card_template(uuid, text[]) to authenticated;

-- ---------- 11) Admin ----------
create or replace function public.admin_card_template_reports()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'template', private.card_template_json(t, null) || jsonb_build_object('status', t.status),
             'owner_id', t.owner_id,
             'reports', (select count(*) from public.card_template_reports r
                          where r.template_id = t.id and (t.reviewed_at is null or r.created_at > t.reviewed_at)),
             'reasons', (select coalesce(jsonb_object_agg(x.reason, x.n), '{}'::jsonb) from (
                           select r.reason, count(*) as n from public.card_template_reports r
                            where r.template_id = t.id and (t.reviewed_at is null or r.created_at > t.reviewed_at)
                            group by r.reason) x),
             'reviewed_at', t.reviewed_at)
           order by t.status = 'hidden' desc, t.updated_at desc)
      from public.card_templates t
     where t.status = 'hidden'
        or (t.status = 'published' and exists (select 1 from public.card_template_reports r
                                                where r.template_id = t.id and (t.reviewed_at is null or r.created_at > t.reviewed_at)))),
    '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_card_template_reports() from public, anon;
grant execute on function public.admin_card_template_reports() to authenticated;

create or replace function public.admin_set_card_template_status(p_id uuid, p_status text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if coalesce(p_status, '') not in ('published', 'hidden', 'removed') then raise exception 'invalid status' using errcode = '22023'; end if;
  update public.card_templates
     set status = p_status, updated_at = now(),
         reviewed_at = case when p_status = 'published' then now() else reviewed_at end
   where id = p_id;
  return found;
end;
$$;
revoke execute on function public.admin_set_card_template_status(uuid, text) from public, anon;
grant execute on function public.admin_set_card_template_status(uuid, text) to authenticated;

-- ---------- 12) Offizielle Xyntal-Vorlagen ----------
-- Feste Kurznamen; ein erneuter Lauf aktualisiert Name, Beschreibung, Kategorien und Design, Zähler bleiben.
insert into public.card_templates (slug, owner_id, name, description, tags, design) values
  ('xyntal-nachtblau', null, 'Nachtblau', 'Ruhig und dunkel, mit dem Xyntal-Blau als einziger Farbe.', array['minimal', 'dark'],
    '{"theme":"custom","c1":"#4C8DFF","c2":"#1E2A44","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"grain"}'),
  ('xyntal-papier', null, 'Papier', 'Hell, klar, viel Luft. Für alle, die es schlicht mögen.', array['minimal', 'light'],
    '{"theme":"mono","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"none"}'),
  ('xyntal-daemmerung', null, 'Dämmerung', 'Warme Farben, die langsam ineinander laufen.', array['colorful', 'animated'],
    '{"theme":"sunset","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"mesh","bg":"dusk"}'),
  ('xyntal-raster', null, 'Raster', 'Für Entwickler:innen: Gitter, kühle Farben, Netzwerk-Effekt.', array['tech', 'dark'],
    '{"theme":"ocean","surface":"dark","shape":"rounded","layout":"left","effect":"network","fx":"soft","banner":"grid","bg":"grain"}'),
  ('xyntal-atelier', null, 'Atelier', 'Bunt und verspielt, zentriert, für Kreative.', array['creative', 'colorful'],
    '{"theme":"aurora","surface":"dark","shape":"circle","layout":"center","effect":"aurora","fx":"soft","banner":"waves","bg":"dusk"}'),
  ('xyntal-sternenstaub', null, 'Sternenstaub', 'Feiner Sternenstaub zieht langsam über die ganze Karte.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#8FB6FF","c2":"#2B3A78","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"stars","bg":"stardust"}'),
  ('xyntal-gitterlicht', null, 'Gitterlicht', 'Ein Lichtpuls läuft durch ein ruhiges Gitter.', array['animated', 'tech'],
    '{"theme":"ocean","surface":"dark","shape":"rounded","layout":"left","effect":"edge","fx":"soft","banner":"scan","bg":"gridlight"}'),
  ('xyntal-schleier', null, 'Schleier', 'Weiche Farbschleier, die sich kaum merklich bewegen.', array['animated', 'colorful'],
    '{"theme":"aurora","surface":"dark","shape":"circle","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"veil"}'),
  ('xyntal-wellen', null, 'Wellen', 'Feine Linien wie Wasser, in Blau und Grün.', array['animated', 'minimal'],
    '{"theme":"ocean","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"waves","bg":"ripple"}'),
  ('xyntal-prisma', null, 'Prisma', 'Nur für die Vertrauensstufe Vorbild: Licht bricht sich über die ganze Karte.', array['animated', 'colorful'],
    '{"theme":"aurora","surface":"dark","shape":"rounded","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"prism"}'),
  ('xyntal-mythos', null, 'Mythos', 'Für Mitglieder mit einem mythischen Abzeichen.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#E8C46A","c2":"#6B3FA0","surface":"dark","shape":"circle","layout":"center","effect":"edge","fx":"soft","banner":"glow","bg":"mythos"}'),
  ('xyntal-polarlicht', null, 'Polarlicht', 'Grüne und violette Lichtvorhänge wehen über die Karte.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#3FE0A5","c2":"#7B5CFF","surface":"dark","shape":"circle","layout":"left","effect":"aurora","fx":"soft","banner":"stars","bg":"aurora"}'),
  ('xyntal-holo', null, 'Holo', 'Regenbogen-Folie wie bei einer seltenen Sammelkarte.', array['animated', 'colorful'],
    '{"theme":"aurora","surface":"dark","shape":"rounded","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"holo"}'),
  ('xyntal-perlmutt', null, 'Perlmutt', 'Holofolie auf hellem Grund, zart und edel.', array['light', 'animated'],
    '{"theme":"custom","c1":"#9B7BFF","c2":"#3FB8D0","surface":"light","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"holo"}'),
  ('xyntal-rauch', null, 'Rauch', 'Farbiger Rauch, langsam und ein bisschen geheimnisvoll.', array['dark', 'animated'],
    '{"theme":"custom","c1":"#FF5F8F","c2":"#5B4BFF","surface":"dark","shape":"circle","layout":"left","effect":"none","fx":"soft","banner":"mesh","bg":"smoke"}'),
  ('xyntal-lagune', null, 'Lagune', 'Türkis und Tiefblau ziehen wie Wasser in Bewegung.', array['colorful', 'animated'],
    '{"theme":"custom","c1":"#2EE6D6","c2":"#1C5BFF","surface":"dark","shape":"rounded","layout":"center","effect":"tilt","fx":"soft","banner":"flow","bg":"smoke"}'),
  ('xyntal-synthwave', null, 'Synthwave', 'Retro-Sonne über einem Gitterboden, direkt aus den Achtzigern.', array['creative', 'animated', 'colorful'],
    '{"theme":"sunset","surface":"dark","shape":"rounded","layout":"center","effect":"edge","fx":"soft","banner":"stripes","bg":"horizon"}'),
  ('xyntal-neonhorizont', null, 'Neonhorizont', 'Pink und Cyan am Horizont, mit Netzwerk-Effekt.', array['tech', 'animated'],
    '{"theme":"custom","c1":"#FF3DCB","c2":"#3FD8FF","surface":"dark","shape":"rounded","layout":"left","effect":"network","fx":"soft","banner":"scan","bg":"horizon"}'),
  ('xyntal-sternbild', null, 'Sternbild', 'Verbundene Sterne für alle, die das große Ganze sehen.', array['dark', 'animated'],
    '{"theme":"custom","c1":"#9FB8FF","c2":"#3A4A9E","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"stars","bg":"constellation"}'),
  ('xyntal-cyber', null, 'Cyber', 'Neon-Gitter, Scan-Banner und Lichtkante.', array['tech', 'animated'],
    '{"theme":"custom","c1":"#FF2E97","c2":"#00E5FF","surface":"dark","shape":"rounded","layout":"left","effect":"edge","fx":"soft","banner":"scan","bg":"gridlight"}'),
  ('xyntal-finsternis', null, 'Finsternis', 'Nur für die Vertrauensstufe Vorbild: Ein leuchtender Ring dreht sich hinter deiner Karte.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#FF9D4D","c2":"#7A2BFF","surface":"dark","shape":"circle","layout":"left","effect":"edge","fx":"soft","banner":"glow","bg":"eclipse"}'),
  ('xyntal-morgenlicht', null, 'Morgenlicht', 'Polarlicht auf hellem Grund, frisch wie ein früher Morgen.', array['light', 'animated'],
    '{"theme":"aurora","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"flow","bg":"aurora"}'),
  ('xyntal-schraffur', null, 'Schraffur', 'Feine Linien gleiten über die Karte. Ruhig, grafisch, kostenlos.', array['minimal', 'creative'],
    '{"theme":"custom","c1":"#E8E4DA","c2":"#7C776C","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"stripes","bg":"lines"}'),
  ('xyntal-terminal', null, 'Terminal', 'Grün auf Schwarz, wie eine Konsole um Mitternacht.', array['tech', 'dark'],
    '{"theme":"custom","c1":"#39FF88","c2":"#127A45","surface":"dark","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"grid","bg":"grain"}'),
  ('xyntal-koralle', null, 'Koralle', 'Hell und warm, mit Koralle und Apricot.', array['light', 'colorful'],
    '{"theme":"custom","c1":"#FF6B5E","c2":"#FFAE3D","surface":"light","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"waves","bg":"dusk"}'),
  ('xyntal-mitternacht', null, 'Mitternacht', 'Zentriert und reduziert, ein kühles Leuchten im Dunkeln.', array['minimal', 'dark'],
    '{"theme":"custom","c1":"#C9D4FF","c2":"#3B4A8C","surface":"dark","shape":"circle","layout":"center","effect":"none","fx":"soft","banner":"glow","bg":"grain"}'),
  ('xyntal-glut', null, 'Glut', 'Orange und Gold, die langsam ineinander glühen.', array['colorful', 'dark'],
    '{"theme":"custom","c1":"#FF6A3D","c2":"#FFB547","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-studio', null, 'Studio', 'Weiß, Schwarz, feine Linien. Wie ein gutes Portfolio.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#1A1A1F","c2":"#6B6B76","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"lines"}'),
  ('xyntal-salbei', null, 'Salbei', 'Sanftes Salbeigrün auf hellem Grund.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#5F8F6E","c2":"#9DBFA4","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"none"}'),
  ('xyntal-sand', null, 'Sand', 'Warme Sandtöne, ruhig wie ein Strand am Abend.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#B0835A","c2":"#D9B98F","surface":"light","shape":"circle","layout":"center","effect":"none","fx":"soft","banner":"waves","bg":"grain"}'),
  ('xyntal-graphit', null, 'Graphit', 'Dunkelgrau mit feiner Körnung. Nichts lenkt ab.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#B8BCC6","c2":"#4A4E58","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"grain"}'),
  ('xyntal-kreide', null, 'Kreide', 'Weiß wie eine frische Tafel, mit feinen Linien.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#2E2E36","c2":"#8A8A96","surface":"light","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"stripes","bg":"lines"}'),
  ('xyntal-tinte', null, 'Tinte', 'Tiefes Tintenblau mit grafischen Linien.', array['dark', 'creative'],
    '{"theme":"custom","c1":"#7A95FF","c2":"#2A3A8B","surface":"dark","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"stripes","bg":"lines"}'),
  ('xyntal-lavendel', null, 'Lavendel', 'Lavendel und Flieder, hell und verträumt.', array['light', 'colorful'],
    '{"theme":"custom","c1":"#8B5CF6","c2":"#D946EF","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-minze', null, 'Minze', 'Frisches Minzgrün, klar und aufgeräumt.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#0F9F75","c2":"#2BB5A8","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"dots","bg":"none"}'),
  ('xyntal-kirschbluete', null, 'Kirschblüte', 'Zartes Pink, das sanft ineinander fließt.', array['light', 'colorful'],
    '{"theme":"custom","c1":"#E11D74","c2":"#F472B6","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-espresso', null, 'Espresso', 'Kaffeebraun und Crema auf dunklem Grund.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#D4A373","c2":"#7A4E2D","surface":"dark","shape":"circle","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"grain"}'),
  ('xyntal-wald', null, 'Wald', 'Sattes Grün wie ein Wald nach dem Regen.', array['dark', 'creative'],
    '{"theme":"custom","c1":"#4ADE80","c2":"#166534","surface":"dark","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"mesh","bg":"dusk"}'),
  ('xyntal-tiefsee', null, 'Tiefsee', 'Blau und Türkis aus der Tiefe des Meeres.', array['dark', 'colorful'],
    '{"theme":"ocean","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"waves","bg":"dusk"}'),
  ('xyntal-abendrot', null, 'Abendrot', 'Die Farben eines Sonnenuntergangs auf hellem Grund.', array['light', 'colorful'],
    '{"theme":"sunset","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"mesh","bg":"dusk"}'),
  ('xyntal-bauhaus', null, 'Bauhaus', 'Rot und Blau, klare Formen, strenge Linien.', array['light', 'creative'],
    '{"theme":"custom","c1":"#E63946","c2":"#1D3557","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"stripes","bg":"lines"}'),
  ('xyntal-blaupause', null, 'Blaupause', 'Wie ein technischer Plan: hellblau auf dunkelblau.', array['tech', 'dark'],
    '{"theme":"custom","c1":"#7DD3FC","c2":"#2563EB","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"grid","bg":"lines"}'),
  ('xyntal-pixel', null, 'Pixel', 'Pink und Cyan mit Punkten, ein bisschen Spielkonsole.', array['tech', 'creative'],
    '{"theme":"custom","c1":"#FF5FD2","c2":"#3FD8FF","surface":"dark","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"dots","bg":"grain"}'),
  ('xyntal-bernstein', null, 'Bernstein', 'Warmes Honiggelb, das von innen leuchtet.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#FFB547","c2":"#C2410C","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-eis', null, 'Eis', 'Kühles Eisblau, zentriert und klar.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#A5F3FC","c2":"#3B82F6","surface":"dark","shape":"circle","layout":"center","effect":"none","fx":"soft","banner":"glow","bg":"grain"}'),
  ('xyntal-rose', null, 'Rosé', 'Rosa und Beere, weich verlaufen.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#F9A8D4","c2":"#BE185D","surface":"dark","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"mesh","bg":"dusk"}'),
  ('xyntal-olive', null, 'Olive', 'Olivgrün auf hellem Papier, natürlich und ruhig.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#5A6E3A","c2":"#8A9A5B","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"grain"}'),
  ('xyntal-schiefer', null, 'Schiefer', 'Schiefergrau mit Raster und feinen Linien.', array['tech', 'minimal'],
    '{"theme":"custom","c1":"#94A3B8","c2":"#475569","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"grid","bg":"lines"}'),
  ('xyntal-monitor', null, 'Monitor', 'Bernsteinfarben wie ein alter Bildschirm.', array['tech', 'dark'],
    '{"theme":"custom","c1":"#FFB000","c2":"#9A5B00","surface":"dark","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"grid","bg":"grain"}'),
  ('xyntal-zuckerwatte', null, 'Zuckerwatte', 'Pink und Himmelblau, leicht wie Zuckerwatte.', array['light', 'colorful'],
    '{"theme":"custom","c1":"#F04DB8","c2":"#3B9EF5","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"mesh","bg":"dusk"}'),
  ('xyntal-schwarzweiss', null, 'Schwarzweiß', 'Nur Schwarz, Weiß und Grau. Zeitlos.', array['dark', 'minimal'],
    '{"theme":"mono","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"none"}'),
  ('xyntal-skizze', null, 'Skizze', 'Bleistiftgrau mit Punkten und Linien, wie ein Skizzenbuch.', array['light', 'creative'],
    '{"theme":"custom","c1":"#3B3B44","c2":"#8C919B","surface":"light","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"dots","bg":"lines"}'),
  ('xyntal-vulkan', null, 'Vulkan', 'Glühendes Rot auf dunklem Gestein.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#FF4D2E","c2":"#991B1B","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-ultraviolett', null, 'Ultraviolett', 'Kräftiges Violett, zentriert und weich.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#B57BFF","c2":"#5B21B6","surface":"dark","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"mesh","bg":"dusk"}'),
  ('xyntal-smaragd', null, 'Smaragd', 'Edles Smaragdgrün mit einem leisen Leuchten.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#34D399","c2":"#047857","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"glow","bg":"grain"}'),
  ('xyntal-saphir', null, 'Saphir', 'Tiefes Saphirblau, das langsam schimmert.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#60A5FA","c2":"#1E40AF","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-rubin', null, 'Rubin', 'Leuchtendes Rubinrot auf Schwarz.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#FB7185","c2":"#9F1239","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-messing', null, 'Messing', 'Messing und Streifen, ein bisschen Werkstatt.', array['dark', 'creative'],
    '{"theme":"custom","c1":"#D4A84B","c2":"#7A5A1A","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"stripes","bg":"grain"}'),
  ('xyntal-papierflieger', null, 'Papierflieger', 'Hell, blau und leicht, mit feinen Linien.', array['light', 'creative'],
    '{"theme":"custom","c1":"#2563EB","c2":"#60A5FA","surface":"light","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"waves","bg":"lines"}'),
  ('xyntal-kaffeehaus', null, 'Kaffeehaus', 'Cremeweiß und Mokka, gemütlich wie ein Café.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#7C5A3A","c2":"#B08560","surface":"light","shape":"circle","layout":"left","effect":"none","fx":"soft","banner":"solid","bg":"grain"}'),
  ('xyntal-neonpink', null, 'Neonpink', 'Knalliges Pink und Violett, das leuchtet.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#FF2E97","c2":"#8B5CF6","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"dusk"}'),
  ('xyntal-gletscher', null, 'Gletscher', 'Gletscherblau auf Weiß, kühl und klar.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#0284C7","c2":"#22B8CF","surface":"light","shape":"circle","layout":"center","effect":"none","fx":"soft","banner":"waves","bg":"none"}'),
  ('xyntal-galaxie', null, 'Galaxie', 'Violette Sterne ziehen über eine dunkle Galaxie.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#C084FC","c2":"#4338CA","surface":"dark","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"stars","bg":"stardust"}'),
  ('xyntal-milchstrasse', null, 'Milchstraße', 'Helles Sternenband auf Indigo.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#E0E7FF","c2":"#4F46E5","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"stars","bg":"stardust"}'),
  ('xyntal-nachtflug', null, 'Nachtflug', 'Ein Puls im Banner, Sterne unter dir.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#7DD3FC","c2":"#0369A1","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"pulse","bg":"stardust"}'),
  ('xyntal-hyperraum', null, 'Hyperraum', 'Sterne, Scan-Linie und Lichtkante: bereit zum Sprung.', array['animated', 'tech'],
    '{"theme":"custom","c1":"#E0E7FF","c2":"#7C3AED","surface":"dark","shape":"rounded","layout":"center","effect":"edge","fx":"soft","banner":"scan","bg":"stardust"}'),
  ('xyntal-serverraum', null, 'Serverraum', 'Cyan-Licht pulsiert durch ein Gitter, mit Netzwerk-Effekt.', array['tech', 'animated'],
    '{"theme":"custom","c1":"#22D3EE","c2":"#0E7490","surface":"dark","shape":"rounded","layout":"left","effect":"network","fx":"soft","banner":"scan","bg":"gridlight"}'),
  ('xyntal-code', null, 'Code', 'Grünes Gitterlicht für alle, die Code schreiben.', array['tech', 'animated'],
    '{"theme":"custom","c1":"#4ADE80","c2":"#15803D","surface":"dark","shape":"rounded","layout":"left","effect":"network","fx":"soft","banner":"grid","bg":"gridlight"}'),
  ('xyntal-laser', null, 'Laser', 'Rot und Violett, scharf wie ein Laser.', array['tech', 'animated'],
    '{"theme":"custom","c1":"#F43F5E","c2":"#7C3AED","surface":"dark","shape":"rounded","layout":"left","effect":"edge","fx":"soft","banner":"scan","bg":"gridlight"}'),
  ('xyntal-seide', null, 'Seide', 'Weiche Schleier in Rosa und Violett, wie Seide.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#F0ABFC","c2":"#7C3AED","surface":"dark","shape":"circle","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"veil"}'),
  ('xyntal-nebelmeer', null, 'Nebelmeer', 'Blaue Schleier über einem stillen Meer.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#A5B4FC","c2":"#3730A3","surface":"dark","shape":"rounded","layout":"left","effect":"tilt","fx":"soft","banner":"mesh","bg":"veil"}'),
  ('xyntal-opal', null, 'Opal', 'Türkis und Flieder schimmern wie ein Opal.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#5EEAD4","c2":"#A78BFA","surface":"dark","shape":"circle","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"veil"}'),
  ('xyntal-teich', null, 'Teich', 'Ringe auf einem stillen Teich.', array['animated', 'minimal'],
    '{"theme":"custom","c1":"#5EEAD4","c2":"#0F766E","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"waves","bg":"ripple"}'),
  ('xyntal-echo', null, 'Echo', 'Violette Wellen, die langsam nachhallen.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#A78BFA","c2":"#4338CA","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"pulse","bg":"ripple"}'),
  ('xyntal-schallwelle', null, 'Schallwelle', 'Pink und Blau im Takt, mit Nordlicht-Effekt.', array['animated', 'creative'],
    '{"theme":"custom","c1":"#F472B6","c2":"#3B82F6","surface":"dark","shape":"circle","layout":"center","effect":"aurora","fx":"soft","banner":"pulse","bg":"ripple"}'),
  ('xyntal-fjord', null, 'Fjord', 'Polarlicht über einem dunklen Fjord.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#38BDF8","c2":"#22C55E","surface":"dark","shape":"rounded","layout":"left","effect":"aurora","fx":"soft","banner":"stars","bg":"aurora"}'),
  ('xyntal-polarnacht', null, 'Polarnacht', 'Lange Nacht, leuchtender Himmel, scharfe Lichtkante.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#A5B4FC","c2":"#4F46E5","surface":"dark","shape":"circle","layout":"left","effect":"edge","fx":"soft","banner":"stars","bg":"aurora"}'),
  ('xyntal-eisnacht', null, 'Eisnacht', 'Eisblaues Polarlicht, still und klar.', array['animated', 'minimal'],
    '{"theme":"custom","c1":"#BAE6FD","c2":"#0EA5E9","surface":"dark","shape":"circle","layout":"center","effect":"none","fx":"soft","banner":"stars","bg":"aurora"}'),
  ('xyntal-nordkap', null, 'Nordkap', 'Mint und Indigo am Himmel, ganz oben im Norden.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#6EE7B7","c2":"#6366F1","surface":"dark","shape":"rounded","layout":"center","effect":"tilt","fx":"soft","banner":"flow","bg":"aurora"}'),
  ('xyntal-sammelkarte', null, 'Sammelkarte', 'Holofolie, Lichtkante, Fließ-Banner: die seltene Karte.', array['animated', 'colorful'],
    '{"theme":"aurora","surface":"dark","shape":"rounded","layout":"center","effect":"edge","fx":"soft","banner":"flow","bg":"holo"}'),
  ('xyntal-chrom', null, 'Chrom', 'Silber und Folie, glatt wie Chrom.', array['animated', 'dark'],
    '{"theme":"mono","surface":"dark","shape":"rounded","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"holo"}'),
  ('xyntal-seifenblase', null, 'Seifenblase', 'Schillernde Folie auf hellem Grund.', array['light', 'animated'],
    '{"theme":"custom","c1":"#3B82F6","c2":"#DB2777","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"glow","bg":"holo"}'),
  ('xyntal-holografisch', null, 'Holografisch', 'Holofolie in Blau und Grün.', array['animated', 'colorful'],
    '{"theme":"ocean","surface":"dark","shape":"rounded","layout":"left","effect":"holo","fx":"soft","banner":"flow","bg":"holo"}'),
  ('xyntal-gewitter', null, 'Gewitter', 'Dunkle Wolken, ein Puls wie ein Blitz.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#818CF8","c2":"#1E293B","surface":"dark","shape":"rounded","layout":"left","effect":"edge","fx":"soft","banner":"pulse","bg":"smoke"}'),
  ('xyntal-flamme', null, 'Flamme', 'Orange und Rot züngeln wie eine Flamme.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#FB923C","c2":"#DC2626","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"glow","bg":"smoke"}'),
  ('xyntal-absinth', null, 'Absinth', 'Giftgrüner Rauch auf Schwarz.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#A3E635","c2":"#15803D","surface":"dark","shape":"rounded","layout":"left","effect":"none","fx":"soft","banner":"mesh","bg":"smoke"}'),
  ('xyntal-dunst', null, 'Dunst', 'Rosa Dunst auf hellem Grund, weich und leise.', array['light', 'animated'],
    '{"theme":"custom","c1":"#E11D74","c2":"#7C3AED","surface":"light","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"mesh","bg":"smoke"}'),
  ('xyntal-miami', null, 'Miami', 'Pink und Türkis über einem Neon-Horizont.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#F472B6","c2":"#22D3EE","surface":"dark","shape":"circle","layout":"center","effect":"tilt","fx":"soft","banner":"stripes","bg":"horizon"}'),
  ('xyntal-wuestennacht', null, 'Wüstennacht', 'Eine tiefstehende Sonne über dem Sand.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#FDBA74","c2":"#9A3412","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"glow","bg":"horizon"}'),
  ('xyntal-arcade', null, 'Arcade', 'Gelb und Pink, Scan-Linie, Lichtkante: Spielhalle.', array['animated', 'creative'],
    '{"theme":"custom","c1":"#FACC15","c2":"#DB2777","surface":"dark","shape":"rounded","layout":"center","effect":"edge","fx":"soft","banner":"scan","bg":"horizon"}'),
  ('xyntal-astronom', null, 'Astronom', 'Goldene Sterne, zu Bildern verbunden.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#FDE68A","c2":"#1E40AF","surface":"dark","shape":"circle","layout":"left","effect":"tilt","fx":"soft","banner":"stars","bg":"constellation"}'),
  ('xyntal-netzwerk', null, 'Netzwerk', 'Verbundene Punkte, wie dein eigenes Netzwerk.', array['tech', 'animated'],
    '{"theme":"custom","c1":"#67E8F9","c2":"#0E7490","surface":"dark","shape":"rounded","layout":"left","effect":"network","fx":"soft","banner":"grid","bg":"constellation"}'),
  ('xyntal-orion', null, 'Orion', 'Ein Sternbild in Flieder, mit Lichtkante.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#C4B5FD","c2":"#4338CA","surface":"dark","shape":"circle","layout":"center","effect":"edge","fx":"soft","banner":"stars","bg":"constellation"}'),
  ('xyntal-kristall', null, 'Kristall', 'Für Vorbilder: Licht bricht sich wie in einem Kristall.', array['animated', 'colorful'],
    '{"theme":"ocean","surface":"dark","shape":"rounded","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"prism"}'),
  ('xyntal-regenbogen', null, 'Regenbogen', 'Für Vorbilder: alle Farben des Sonnenuntergangs, gebrochen.', array['animated', 'colorful'],
    '{"theme":"sunset","surface":"dark","shape":"circle","layout":"center","effect":"holo","fx":"soft","banner":"flow","bg":"prism"}'),
  ('xyntal-sonnenfinsternis', null, 'Sonnenfinsternis', 'Für Vorbilder: ein goldener Ring vor der Sonne.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#FDE047","c2":"#EA580C","surface":"dark","shape":"circle","layout":"left","effect":"edge","fx":"soft","banner":"glow","bg":"eclipse"}'),
  ('xyntal-blutmond', null, 'Blutmond', 'Für Vorbilder: ein roter Ring in tiefer Nacht.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#F43F5E","c2":"#7F1D1D","surface":"dark","shape":"circle","layout":"left","effect":"edge","fx":"soft","banner":"glow","bg":"eclipse"}'),
  ('xyntal-ereignishorizont', null, 'Ereignishorizont', 'Für Vorbilder: ein leuchtender Ring zwischen Sternen.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#A78BFA","c2":"#0EA5E9","surface":"dark","shape":"rounded","layout":"center","effect":"holo","fx":"soft","banner":"stars","bg":"eclipse"}'),
  ('xyntal-legende', null, 'Legende', 'Für Legenden mit mythischem Abzeichen: Gold steigt auf.', array['animated', 'dark'],
    '{"theme":"custom","c1":"#FDE68A","c2":"#B45309","surface":"dark","shape":"circle","layout":"center","effect":"edge","fx":"soft","banner":"glow","bg":"mythos"}'),
  ('xyntal-phoenix', null, 'Phönix', 'Mit mythischem Abzeichen: Funken in Feuerfarben.', array['animated', 'colorful'],
    '{"theme":"custom","c1":"#FB923C","c2":"#B91C1C","surface":"dark","shape":"circle","layout":"left","effect":"holo","fx":"soft","banner":"glow","bg":"mythos"}')
on conflict (slug) do update
  set name = excluded.name, description = excluded.description, tags = excluded.tags, design = excluded.design, updated_at = now()
  where public.card_templates.owner_id is null;
-- Feste Reihenfolge der offiziellen Vorlagen (bei gleich vielen Nutzungen und Likes): die auffälligsten zuerst.
update public.card_templates t set pin = v.pin
  from (values ('xyntal-holo', 100), ('xyntal-synthwave', 99), ('xyntal-polarlicht', 98), ('xyntal-finsternis', 97), ('xyntal-mythos', 96),
          ('xyntal-rauch', 95), ('xyntal-cyber', 94), ('xyntal-sternbild', 93), ('xyntal-prisma', 92), ('xyntal-neonhorizont', 91),
          ('xyntal-lagune', 90), ('xyntal-perlmutt', 89), ('xyntal-morgenlicht', 88), ('xyntal-sternenstaub', 87), ('xyntal-schleier', 86),
          ('xyntal-gitterlicht', 85), ('xyntal-wellen', 84), ('xyntal-daemmerung', 83), ('xyntal-glut', 82), ('xyntal-koralle', 81),
          ('xyntal-schraffur', 80), ('xyntal-studio', 79), ('xyntal-terminal', 78), ('xyntal-mitternacht', 77), ('xyntal-nachtblau', 76),
          ('xyntal-raster', 75), ('xyntal-atelier', 74), ('xyntal-papier', 73), ('xyntal-salbei', 72), ('xyntal-sand', 71),
          ('xyntal-graphit', 70), ('xyntal-kreide', 69), ('xyntal-tinte', 68), ('xyntal-lavendel', 67), ('xyntal-minze', 66),
          ('xyntal-kirschbluete', 65), ('xyntal-espresso', 64), ('xyntal-wald', 63), ('xyntal-tiefsee', 62), ('xyntal-abendrot', 61),
          ('xyntal-bauhaus', 60), ('xyntal-blaupause', 59), ('xyntal-pixel', 58), ('xyntal-bernstein', 57), ('xyntal-eis', 56),
          ('xyntal-rose', 55), ('xyntal-olive', 54), ('xyntal-schiefer', 53), ('xyntal-monitor', 52), ('xyntal-zuckerwatte', 51),
          ('xyntal-schwarzweiss', 50), ('xyntal-skizze', 49), ('xyntal-vulkan', 48), ('xyntal-ultraviolett', 47), ('xyntal-smaragd', 46),
          ('xyntal-saphir', 45), ('xyntal-rubin', 44), ('xyntal-messing', 43), ('xyntal-papierflieger', 42), ('xyntal-kaffeehaus', 41),
          ('xyntal-neonpink', 40), ('xyntal-gletscher', 39), ('xyntal-galaxie', 38), ('xyntal-milchstrasse', 37), ('xyntal-nachtflug', 36),
          ('xyntal-hyperraum', 35), ('xyntal-serverraum', 34), ('xyntal-code', 33), ('xyntal-laser', 32), ('xyntal-seide', 31),
          ('xyntal-nebelmeer', 30), ('xyntal-opal', 29), ('xyntal-teich', 28), ('xyntal-echo', 27), ('xyntal-schallwelle', 26),
          ('xyntal-fjord', 25), ('xyntal-polarnacht', 24), ('xyntal-eisnacht', 23), ('xyntal-nordkap', 22), ('xyntal-sammelkarte', 21),
          ('xyntal-chrom', 20), ('xyntal-seifenblase', 19), ('xyntal-holografisch', 18), ('xyntal-gewitter', 17), ('xyntal-flamme', 16),
          ('xyntal-absinth', 15), ('xyntal-dunst', 14), ('xyntal-miami', 13), ('xyntal-wuestennacht', 12), ('xyntal-arcade', 11),
          ('xyntal-astronom', 10), ('xyntal-netzwerk', 9), ('xyntal-orion', 8), ('xyntal-kristall', 7), ('xyntal-regenbogen', 6),
          ('xyntal-sonnenfinsternis', 5), ('xyntal-blutmond', 4), ('xyntal-ereignishorizont', 3), ('xyntal-legende', 2), ('xyntal-phoenix', 1)) as v(slug, pin)
 where t.slug = v.slug and t.owner_id is null;

-- ---------- 13) Wunsch-Links „vorlagen“ und „templates“ reservieren ----------
-- Funktion wie in 20261217120000_abzeichen_bestenlisten.sql, v_pages um 'vorlagen', 'templates' ergänzt.
-- Vorher prüfen: select handle, user_id, name from public.waitlist_cards where handle in ('vorlagen', 'templates');
create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_pages constant text[] := array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen', 'claude-verbinden', 'abzeichen', 'vorlagen', 'templates'];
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

commit;
