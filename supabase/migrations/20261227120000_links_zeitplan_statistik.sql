-- Link-Seite xyntal.com/name: zeitgesteuerte Links und Statistik ohne Cookies.
--
-- Zeitplan
-- • profile_links.visible_from / visible_until: ein Link erscheint erst ab / nur bis zu diesem Zeitpunkt.
--   get_my_links liefert beides ('from', 'until'), save_my_links nimmt es an (ISO-Zeit oder leer).
--   get_public_card zeigt nur Links, deren Zeitfenster gerade offen ist; track_link_click und
--   track_card_event zählen nur solche.
--
-- Statistik (ohne Cookies, ohne IP, ohne Kennung des Besuchers)
-- • card_stats_daily: Tageszähler je Konto. Pro Ereignis (Aufruf der Seite oder Klick auf einen Link)
--   steigen die Zeilen 'total', 'ref' (nur die Domain der Herkunft, sonst 'direkt'), 'device'
--   (mobil/tablet/desktop) und 'country' (zwei Buchstaben, im Browser aus der Zeitzone geschätzt).
--   Höchstens 40 verschiedene Herkunfts-Domains je Konto und Tag, danach 'andere'.
-- • track_card_event(handle, kind, link, ref, device, country) für anon/authenticated. Zählt auch die
--   bisherigen Zähler (waitlist_cards.page_views, profile_links.clicks) weiter; der eigene Aufruf zählt
--   nicht, höchstens ein Ereignis je Seite (bzw. Link) und Sekunde wie bisher.
-- • get_my_card_stats(p_days): für alle Mitglieder Aufrufe und Klicks gesamt, je Link und als Verlauf
--   (Free: 7 Tage). Mit bezahltem Tarif (is_premium) oder als Admin bis 365 Tage und zusätzlich Herkunft,
--   Gerät und Land ('detail': true).
-- • service_card_stats(p_uid, p_days): dasselbe für den App-Server (MCP-Werkzeug), nur service_role.
-- • get_my_links liefert Klicks je Link jetzt für alle (vorher nur mit Paid).
-- • Zeilen älter als 400 Tage räumt track_card_event nebenbei weg (höchstens einmal je Konto und Tag).
--
-- Nach 20261226120000_seiten_zielgruppen_blog.sql ausführen. Darf mehrfach laufen.
-- Test: tests/links_zeitplan_statistik.sql
begin;

-- ---------- Zeitplan ----------
alter table public.profile_links add column if not exists visible_from timestamptz;
alter table public.profile_links add column if not exists visible_until timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profile_links_visible_window') then
    alter table public.profile_links add constraint profile_links_visible_window
      check (visible_from is null or visible_until is null or visible_until > visible_from);
  end if;
end $$;

-- Ist das Zeitfenster eines Links gerade offen?
create or replace function public.link_window_open(p_from timestamptz, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select (p_from is null or p_from <= now()) and (p_until is null or now() < p_until);
$$;
grant execute on function public.link_window_open(timestamptz, timestamptz) to anon, authenticated, service_role;

create or replace function public.get_my_links()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'title', l.title, 'url', l.url, 'icon', l.icon, 'active', l.active,
    'from', l.visible_from, 'until', l.visible_until,
    'clicks', l.clicks) order by l.position, l.created_at), '[]'::jsonb)
  from public.profile_links l
  where l.user_id = auth.uid();
$$;
revoke execute on function public.get_my_links() from public, anon;
grant execute on function public.get_my_links() to authenticated;

-- ISO-Zeit aus der Eingabe, leer/ungültig → null (statt den ganzen Stapel scheitern zu lassen).
create or replace function public.link_time(p text)
returns timestamptz language plpgsql immutable set search_path = '' as $$
begin
  if p is null or btrim(p) = '' then return null; end if;
  return p::timestamptz;
exception when others then
  return null;
end;
$$;
revoke execute on function public.link_time(text) from public, anon, authenticated;

create or replace function public.save_my_links(p_links jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_max int;
  v_item jsonb;
  v_pos int := 0;
  v_id uuid;
  v_keep uuid[] := '{}';
  v_title text;
  v_url text;
  v_icon text;
  v_from timestamptz;
  v_until timestamptz;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = v_uid and public.ban_active(banned, banned_until)) then
    raise exception 'account banned' using errcode = '42501';
  end if;
  if jsonb_typeof(p_links) is distinct from 'array' then raise exception 'links must be an array' using errcode = '22023'; end if;
  v_max := coalesce(public.link_limit(v_uid), 15);
  if jsonb_array_length(p_links) > v_max then
    raise exception 'link limit % reached', v_max using errcode = '54000';
  end if;

  for v_item in select * from jsonb_array_elements(p_links) loop
    v_title := btrim(coalesce(v_item->>'title', ''));
    v_url := btrim(coalesce(v_item->>'url', ''));
    v_icon := lower(coalesce(nullif(v_item->>'icon', ''), 'link'));
    v_from := public.link_time(v_item->>'from');
    v_until := public.link_time(v_item->>'until');
    if v_from is not null and v_until is not null and v_until <= v_from then
      raise exception 'link window: until must be after from' using errcode = '22023';
    end if;
    v_id := case when coalesce(v_item->>'id', '') ~ '^[0-9a-f-]{36}$' then (v_item->>'id')::uuid end;
    if v_id is not null and exists (select 1 from public.profile_links where id = v_id and user_id = v_uid) then
      update public.profile_links
         set title = v_title, url = v_url, icon = v_icon, position = v_pos,
             active = coalesce((v_item->>'active')::boolean, true),
             visible_from = v_from, visible_until = v_until
       where id = v_id and user_id = v_uid;
    else
      insert into public.profile_links (user_id, title, url, icon, position, active, visible_from, visible_until)
      values (v_uid, v_title, v_url, v_icon, v_pos, coalesce((v_item->>'active')::boolean, true), v_from, v_until)
      returning id into v_id;
    end if;
    v_keep := v_keep || v_id;
    v_pos := v_pos + 1;
  end loop;

  delete from public.profile_links where user_id = v_uid and not (id = any (v_keep));
  return public.get_my_links();
end;
$$;
revoke execute on function public.save_my_links(jsonb) from public, anon;
grant execute on function public.save_my_links(jsonb) to authenticated;

create or replace function public.track_link_click(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.profile_links l set clicks = l.clicks + 1, last_clicked_at = now()
  where l.id = p_id and l.active and public.link_window_open(l.visible_from, l.visible_until)
    and (l.last_clicked_at is null or l.last_clicked_at < now() - interval '1 second')
    and exists (select 1 from public.waitlist_cards c where c.user_id = l.user_id and c.is_public);
$$;
revoke execute on function public.track_link_click(uuid) from public;
grant execute on function public.track_link_click(uuid) to anon, authenticated;

-- Wie 20261209130000_creator_abzeichen.sql, Links nur mit offenem Zeitfenster.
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
      'page', c.page,
      'views', c.page_views,
      'user_id', case when auth.uid() is not null then c.user_id end,
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      -- über to_jsonb: läuft auch, wo die Spalte is_creator (20261209130000_creator_abzeichen.sql) noch fehlt
      'is_creator', coalesce((to_jsonb(p)->>'is_creator')::boolean, false),
      'is_premium', coalesce(p.is_premium, false),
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
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$';
$$;
revoke execute on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

-- ---------- Statistik ----------
create table if not exists public.card_stats_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('view', 'click')),
  link_id text not null default '',
  dim text not null check (dim in ('total', 'ref', 'device', 'country')),
  val text not null default '' check (char_length(val) <= 80),
  n bigint not null default 0,
  primary key (user_id, day, kind, link_id, dim, val)
);
create index if not exists card_stats_daily_user_day on public.card_stats_daily (user_id, day);
alter table public.card_stats_daily enable row level security;
revoke all on public.card_stats_daily from anon, authenticated;

-- Letzte Aufräumrunde je Konto (höchstens einmal am Tag)
alter table public.waitlist_cards add column if not exists stats_pruned_on date;

create or replace function public.track_card_event(p_handle text, p_kind text, p_link uuid default null,
  p_ref text default '', p_device text default '', p_country text default '')
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_card public.waitlist_cards%rowtype;
  v_day date := (now() at time zone 'Europe/Berlin')::date;
  v_link text := '';
  v_ref text;
  v_device text;
  v_country text;
  v_rows int;
begin
  if p_kind not in ('view', 'click') then return; end if;
  select * into v_card from public.waitlist_cards c
   where c.handle = lower(trim(coalesce(p_handle, ''))) and c.is_public and c.user_id is not null;
  if v_card.id is null then return; end if;
  if exists (select 1 from public.profiles p where p.id = v_card.user_id and public.ban_active(p.banned, p.banned_until)) then return; end if;

  if p_kind = 'view' then
    -- Eigener Aufruf zählt nicht; höchstens ein Aufruf je Seite und Sekunde (wie track_page_view)
    if v_card.user_id = coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then return; end if;
    update public.waitlist_cards c set page_views = c.page_views + 1, page_viewed_at = now()
     where c.id = v_card.id and (c.page_viewed_at is null or c.page_viewed_at < now() - interval '1 second');
    get diagnostics v_rows = row_count;
  else
    if p_link is null then return; end if;
    update public.profile_links l set clicks = l.clicks + 1, last_clicked_at = now()
     where l.id = p_link and l.user_id = v_card.user_id and l.active
       and public.link_window_open(l.visible_from, l.visible_until)
       and (l.last_clicked_at is null or l.last_clicked_at < now() - interval '1 second');
    get diagnostics v_rows = row_count;
    v_link := p_link::text;
  end if;
  if v_rows = 0 then return; end if;

  -- Nur die Domain der Herkunft, ohne www.; die eigene Seite und leere Angaben sind 'direkt'
  v_ref := lower(btrim(coalesce(p_ref, '')));
  v_ref := regexp_replace(v_ref, '^www\.', '');
  if v_ref = '' or v_ref !~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' or char_length(v_ref) > 80
     or v_ref in ('xyntal.com', 'xyntal.de') then
    v_ref := 'direkt';
  elsif (select count(distinct s.val) from public.card_stats_daily s
          where s.user_id = v_card.user_id and s.day = v_day and s.dim = 'ref') >= 40
        and not exists (select 1 from public.card_stats_daily s
          where s.user_id = v_card.user_id and s.day = v_day and s.dim = 'ref' and s.val = v_ref) then
    v_ref := 'andere';
  end if;
  v_device := case when p_device in ('mobil', 'tablet', 'desktop') then p_device else 'andere' end;
  v_country := case when coalesce(p_country, '') ~ '^[A-Z]{2}$' then p_country else '??' end;

  insert into public.card_stats_daily as s (user_id, day, kind, link_id, dim, val, n)
  values (v_card.user_id, v_day, p_kind, v_link, 'total', '', 1),
         (v_card.user_id, v_day, p_kind, '', 'ref', v_ref, 1),
         (v_card.user_id, v_day, p_kind, '', 'device', v_device, 1),
         (v_card.user_id, v_day, p_kind, '', 'country', v_country, 1)
  on conflict (user_id, day, kind, link_id, dim, val) do update set n = s.n + 1;

  -- Alte Zeilen nebenbei entfernen
  if v_card.stats_pruned_on is distinct from v_day then
    delete from public.card_stats_daily s where s.user_id = v_card.user_id and s.day < v_day - 400;
    update public.waitlist_cards set stats_pruned_on = v_day where id = v_card.id;
  end if;
end;
$$;
revoke execute on function public.track_card_event(text, text, uuid, text, text, text) from public;
grant execute on function public.track_card_event(text, text, uuid, text, text, text) to anon, authenticated;

-- Auswertung für ein Konto (intern). p_detail: Herkunft, Gerät, Land mitliefern.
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

create or replace function public.card_stats_detail_allowed(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_premium or p.is_admin from public.profiles p where p.id = p_uid), false);
$$;
revoke execute on function public.card_stats_detail_allowed(uuid) from public, anon, authenticated, service_role;

create or replace function public.get_my_card_stats(p_days int default 7)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return public.card_stats_for(v_uid, p_days, public.card_stats_detail_allowed(v_uid));
end;
$$;
revoke execute on function public.get_my_card_stats(int) from public, anon;
grant execute on function public.get_my_card_stats(int) to authenticated;

create or replace function public.service_card_stats(p_uid uuid, p_days int default 7)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  return public.card_stats_for(p_uid, p_days, public.card_stats_detail_allowed(p_uid));
end;
$$;
revoke execute on function public.service_card_stats(uuid, int) from public, anon, authenticated;
grant execute on function public.service_card_stats(uuid, int) to service_role;

commit;
