-- Abzeichen und Bestenlisten für xyntal.com/abzeichen (public/abzeichen.html, public/pages/abzeichen.js).
--
-- NOCH NICHT AUSGEFÜHRT. Bewertungen, Aufgaben und Pünktlichkeit liegen bisher nicht in dieser
-- Datenbank (kein Gegenstück in supabase/). Diese Datei legt deshalb nur die Ablage für die
-- fertig berechneten Werte an; berechnet und geschrieben werden sie vom App-Server per Service Role.
-- Bis dahin zeigt die Seite „Bestenlisten starten bald“ (LEADERBOARD_LIVE in public/pages/abzeichen.js).
--
-- Was die Datei anlegt:
--   1) profiles.leaderboard_opt_out  – Opt-out in den Privatsphäre-Einstellungen (nur die eigene Zeile).
--   2) member_badges                 – je Mitglied und Abzeichen: Stufe 0–5, Messwert, Stichprobe, Stand.
--   3) member_trust                  – Vertrauensstufe 0–4 (Neu … Vorbild) und Ø Bewertung für Gleichstände.
--   4) badge_leaderboard(badge, period) – öffentlich, schreibgeschützt, Top 50, nur öffentliche Felder.
--   5) badge_my_rank(badge, period)     – eigener Platz für angemeldete Mitglieder.
--   6) „abzeichen“ als reservierter Wunsch-Link (Seite der Website).
--
-- Sichtbar in den Bestenlisten ist nur, wer
--   • ein öffentliches Profil mit öffentlicher Karte und Wunsch-Link hat (has_public_card),
--   • nicht gesperrt und nicht abgelehnt ist,
--   • leaderboard_opt_out nicht gesetzt hat.
-- Mindestwerte gegen Ausreißer: Fan-Liebling ab 5 Bewertungen, Uhrwerk ab 10 Aufgaben (sample_size).
-- Gesamtpunkte: Bronze 1, Silber 2, Gold 4, Platin 7, Mythisch 12; Gleichstand → höhere
-- Vertrauensstufe, dann bessere Ø Bewertung.
-- Läuft als Transaktion und darf mehrfach laufen.
begin;

-- 1) Opt-out ----------------------------------------------------------------------------------
alter table public.profiles add column if not exists leaderboard_opt_out boolean not null default false;
grant update (leaderboard_opt_out) on public.profiles to authenticated;

-- 2) Abzeichen je Mitglied --------------------------------------------------------------------
create table if not exists public.member_badges (
  user_id          uuid not null references public.profiles (id) on delete cascade,
  badge            text not null check (badge in (
                     'fan-liebling', 'uhrwerk', 'fels', 'blitzantwort', 'unaufhaltsam',
                     'finisher', 'crew-magnet', 'hot-pick', 'chamaeleon', 'echtheitssiegel',
                     'wegbereiter', 'kritikerstimme')),
  tier             smallint not null default 0 check (tier between 0 and 5),
  -- Stufe am Monatsanfang (setzt der App-Server beim Monatswechsel): Grundlage für „Diesen Monat“
  month_start_tier smallint not null default 0 check (month_start_tier between 0 and 5),
  -- Messwert: Live-Abzeichen der aktuelle Wert (Blitzantwort in Minuten, Prozent als 0–100),
  -- Zähl-Abzeichen der Gesamtstand
  value            numeric not null default 0,
  -- Zähl-Abzeichen: Zuwachs im laufenden Monat
  month_value      numeric not null default 0,
  -- Stichprobe für die Mindestwerte (Anzahl Bewertungen bzw. Aufgaben)
  sample_size      integer not null default 0 check (sample_size >= 0),
  updated_at       timestamptz not null default now(),
  primary key (user_id, badge)
);
create index if not exists member_badges_badge_idx on public.member_badges (badge, tier desc, value desc);
alter table public.member_badges enable row level security;
-- Keine Policies für anon/authenticated: gelesen wird nur über die Funktionen unten,
-- geschrieben nur vom App-Server (Service Role umgeht RLS).
revoke all on public.member_badges from anon, authenticated;

-- 3) Vertrauensstufe --------------------------------------------------------------------------
create table if not exists public.member_trust (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  level      smallint not null default 0 check (level between 0 and 4),  -- 0 Neu · 1 Aktiv · 2 Verlässlich · 3 Bewährt · 4 Vorbild
  avg_rating numeric not null default 0 check (avg_rating between 0 and 5),
  updated_at timestamptz not null default now()
);
alter table public.member_trust enable row level security;
revoke all on public.member_trust from anon, authenticated;

-- Punkte je Stufe
create or replace function public.badge_tier_points(p_tier smallint)
returns integer language sql immutable set search_path = '' as $$
  select case p_tier when 1 then 1 when 2 then 2 when 3 then 4 when 4 then 7 when 5 then 12 else 0 end;
$$;
revoke execute on function public.badge_tier_points(smallint) from public;

-- Wer in Bestenlisten erscheinen darf (eine Stelle für beide Funktionen)
create or replace function public.badge_board_members()
returns table (user_id uuid, handle text, name text, avatar_path text, trust smallint, avg_rating numeric)
language sql stable security definer set search_path = '' as $$
  select p.id, c.handle, p.name, p.avatar_path, coalesce(t.level, 0::smallint), coalesce(t.avg_rating, 0)
    from public.profiles p
    join public.waitlist_cards c on c.user_id = p.id and c.is_public and c.handle is not null
    left join public.member_trust t on t.user_id = p.id
   where p.is_public
     and p.status <> 'rejected'
     and not public.ban_active(p.banned, p.banned_until)
     and not p.leaderboard_opt_out;
$$;
revoke execute on function public.badge_board_members() from public;

-- Alle Zeilen einer Liste mit Platz (intern; die öffentlichen Funktionen schneiden zu)
create or replace function public.badge_board_rows(p_badge text, p_period text)
returns table (place bigint, user_id uuid, handle text, name text, avatar_path text,
               badge text, tier smallint, value numeric, points integer, top_badges jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_live constant text[] := array['fan-liebling', 'uhrwerk', 'fels', 'blitzantwort', 'unaufhaltsam'];
  v_month boolean := p_period = 'monat';
begin
  if p_period not in ('monat', 'allzeit') then
    raise exception 'Unbekannter Zeitraum.' using errcode = '22023';
  end if;

  if p_badge = 'gesamt' then
    return query
    with pts as (
      select b.user_id,
             sum(case when v_month and not (b.badge = any (v_live))
                      then greatest(0, public.badge_tier_points(b.tier) - public.badge_tier_points(b.month_start_tier))
                      else public.badge_tier_points(b.tier) end)::integer as points,
             (select jsonb_agg(jsonb_build_object('badge', x.badge, 'tier', x.tier) order by x.tier desc, x.badge)
                from (select b2.badge, b2.tier from public.member_badges b2
                       where b2.user_id = b.user_id and b2.tier > 0
                       order by b2.tier desc, b2.badge limit 3) x) as top_badges
        from public.member_badges b
       where b.tier > 0
       group by b.user_id
    )
    select row_number() over (order by s.points desc, m.trust desc, m.avg_rating desc, m.handle),
           m.user_id, m.handle, m.name, m.avatar_path, 'gesamt'::text, null::smallint, null::numeric,
           s.points, coalesce(s.top_badges, '[]'::jsonb)
      from pts s join public.badge_board_members() m on m.user_id = s.user_id
     where s.points > 0;
    return;
  end if;

  if p_badge not in ('fan-liebling', 'uhrwerk', 'fels', 'blitzantwort', 'unaufhaltsam', 'finisher', 'crew-magnet',
                     'hot-pick', 'chamaeleon', 'echtheitssiegel', 'wegbereiter', 'kritikerstimme') then
    raise exception 'Unbekanntes Abzeichen.' using errcode = '22023';
  end if;

  return query
  with rows as (
    select b.user_id, b.tier,
           -- Live-Abzeichen: immer der aktuelle Wert; Zähl-Abzeichen im Monat: der Zuwachs
           case when v_month and not (p_badge = any (v_live)) then b.month_value else b.value end as v
      from public.member_badges b
     where b.badge = p_badge and b.tier > 0
       and (p_badge <> 'fan-liebling' or b.sample_size >= 5)
       and (p_badge <> 'uhrwerk' or b.sample_size >= 10)
  )
  select row_number() over (
           order by case when v_month and not (p_badge = any (v_live)) then 0 else r.tier end desc,
                    -- Blitzantwort: kürzere Antwortzeit ist besser
                    case when p_badge = 'blitzantwort' then -r.v else r.v end desc,
                    r.tier desc, m.trust desc, m.avg_rating desc, m.handle),
         m.user_id, m.handle, m.name, m.avatar_path, p_badge, r.tier, r.v, null::integer, null::jsonb
    from rows r join public.badge_board_members() m on m.user_id = r.user_id
   where not (v_month and not (p_badge = any (v_live)) and r.v <= 0);
end;
$$;
revoke execute on function public.badge_board_rows(text, text) from public;

-- 4) Öffentliche Bestenliste: Top 50, ohne user_id ---------------------------------------------
create or replace function public.badge_leaderboard(p_badge text, p_period text default 'allzeit')
returns table (place bigint, handle text, name text, avatar_path text,
               badge text, tier smallint, value numeric, points integer, top_badges jsonb)
language sql stable security definer set search_path = '' as $$
  select r.place, r.handle, r.name, r.avatar_path, r.badge, r.tier, r.value, r.points, r.top_badges
    from public.badge_board_rows(p_badge, p_period) r
   order by r.place
   limit 50;
$$;
revoke execute on function public.badge_leaderboard(text, text) from public;
grant execute on function public.badge_leaderboard(text, text) to anon, authenticated;

-- 5) Eigener Platz (nur angemeldet; leer bei Opt-out oder ohne Abzeichen) ----------------------
create or replace function public.badge_my_rank(p_badge text, p_period text default 'allzeit')
returns table (place bigint, handle text, name text, avatar_path text,
               badge text, tier smallint, value numeric, points integer, top_badges jsonb)
language sql stable security definer set search_path = '' as $$
  select r.place, r.handle, r.name, r.avatar_path, r.badge, r.tier, r.value, r.points, r.top_badges
    from public.badge_board_rows(p_badge, p_period) r
   where auth.uid() is not null and r.user_id = auth.uid();
$$;
revoke execute on function public.badge_my_rank(text, text) from public;
grant execute on function public.badge_my_rank(text, text) to authenticated;

-- 6) Wunsch-Link „abzeichen“ reservieren (Funktion wie in 20261216120000_reserve_claude_verbinden_handle.sql)
-- Vorher prüfen, ob jemand den Namen schon hat:
--   select handle, user_id, name from public.waitlist_cards where handle = 'abzeichen';
create or replace function public.reject_page_handles() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_pages constant text[] := array[
      '404', 'index', 'u', 'koppeln', 'app-anmeldung', 'arbeitsstil', 'fuer-dich', 'matching', 'tarif', 'invite', 'meine-seite',
      'empfehlen', 'refer', 'partner', 'kooperationen', 'claude-verbinden', 'abzeichen'];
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
