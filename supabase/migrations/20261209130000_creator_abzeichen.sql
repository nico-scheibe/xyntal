-- Creator-Abzeichen auf der Karte: is_creator, abgeleitet aus profiles.plan = 'Creator'.
-- Nach 20261209120000_creator_tarif.sql ausführen; darf mehrfach laufen.
--
-- • profiles.is_creator: generierte Spalte (plan = 'Creator'), stimmt also von selbst, sobald der
--   App-Sync oder ein Admin den Tarif ändert. Schreiben kann sie niemand.
-- • Öffentlich ist NUR dieses Bit, nicht der Tarif – genau wie is_beta_tester: Die Karte bekommt es
--   über get_member_cards() und get_public_card() (security definer, für anon und authenticated).
--   Ein direktes Spaltenrecht für anon/authenticated gibt es bewusst nicht: 20261202120000 und
--   20261203120000 prüfen beim erneuten Lauf genau ihre Spaltenlisten. Die eigene Zeile liefert
--   get_my_profile() (setof profiles) mit is_creator; service_role liest die Spalte direkt.
-- • get_member_cards() und get_public_card() sind wortgleich aus 20261208120000_ohne_freischaltung.sql
--   übernommen, neu ist allein 'is_creator' hinter 'is_beta_tester'. get_public_card() wird nur angelegt,
--   wenn die laufende Fassung is_creator noch nicht liefert (seit 20261227120000 tut sie das): Die Datei
--   lässt sich so auch nachträglich einspielen, ohne neuere Fassungen zurückzudrehen.
-- • Abfragen:
--   anon/authenticated  POST /rest/v1/rpc/get_public_card  {"p_handle": "<handle>"}  → .is_creator
--                       POST /rest/v1/rpc/get_member_cards {}                        → [].is_creator
--   eigenes Konto       POST /rest/v1/rpc/get_my_profile   {} (authenticated)        → [0].is_creator
--   service_role        GET  /rest/v1/profiles?select=id,is_creator&id=eq.<uuid>
-- • Website: xcard.js zeigt das Abzeichen „Creator“ (auch bei Admins), card-story.js im Story-Bild.
begin;

alter table public.profiles
  add column if not exists is_creator boolean generated always as (coalesce(plan = 'Creator', false)) stored;

-- Grundlage: get_member_cards() und get_public_card() aus 20261208120000_ohne_freischaltung.sql. Neu allein:
--   'is_creator'.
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
    ) order by c.created_at desc), '[]'::jsonb)
  from public.waitlist_cards c
  join public.profiles p on p.id = c.user_id
  cross join lateral (select public.card_contact_hidden(c.user_id) as hidden) h
  where p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(c.user_id);
$$;
revoke execute on function public.get_member_cards() from public;
grant execute on function public.get_member_cards() to anon, authenticated;

-- get_public_card() nur anlegen, wenn die laufende Fassung is_creator noch nicht kennt: Spätere
-- Migrationen (20261227120000_links_zeitplan_statistik.sql: Zeitfenster der Links) haben sie erweitert
-- und lesen is_creator schon selbst. Ein erneuter Lauf dieser Datei darf sie nicht zurückdrehen.
do $do$
begin
  if position('is_creator' in coalesce((select p.prosrc from pg_proc p
      where p.oid = to_regprocedure('public.get_public_card(text)')), '')) > 0 then
    raise notice 'get_public_card() kennt is_creator schon – bleibt unverändert';
    return;
  end if;
  execute $fn$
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
      'is_creator', coalesce(p.is_creator, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'url', l.url, 'icon', l.icon)
                                          order by l.position, l.created_at)
                         from public.profile_links l where l.user_id = c.user_id and l.active), '[]'::jsonb),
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
  $fn$;
  revoke execute on function public.get_public_card(text) from public;
  grant execute on function public.get_public_card(text) to anon, authenticated;
end
$do$;

notify pgrst, 'reload schema';
commit;
