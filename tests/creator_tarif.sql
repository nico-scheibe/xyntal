-- Tarif „Creator“ (Migration 20261209120000_creator_tarif.sql): dieselben Grenzen wie Ultra,
-- alle anderen Tarife unverändert. Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/creator_tarif.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create table public.profiles(
  id uuid primary key,
  plan text not null default 'Free',
  is_admin boolean not null default false,
  is_premium boolean not null default false
);
create table public.profile_links(id bigint generated always as identity, user_id uuid not null);
-- wie in 20261107190000_banner_limits_table.sql (ruft nur avatar_video_limit_bytes auf)
-- avatar_video_limit_bytes kommt erst mit der Migration; bis dahin den Rumpf nicht prüfen
set check_function_bodies = off;
create function public.banner_video_limit_bytes(p_plan text, p_admin boolean)
returns bigint language sql immutable set search_path = '' as $$
  select public.avatar_video_limit_bytes(p_plan, p_admin);
$$;
reset check_function_bodies;

-- Tarife (auch die alten Ids) mit is_premium wie in der App; ein Admin; ein Konto mit unbekanntem Tarif
insert into public.profiles (id, plan, is_admin, is_premium)
select ('00000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, pl, false, pl not in ('Free', 'Start')
  from unnest(array['Free', 'Start', 'Plus', 'Forge', 'Pulse', 'Pro', 'Crew', 'Nexus', 'Ultra', 'Foundry', 'Ascend',
                    'Creator', 'Enterprise', 'Enterprise+', 'Works', 'Works Custom', 'Unbekannt'])
       with ordinality as t(pl, i);
insert into public.profiles (id, plan, is_admin, is_premium)
values ('00000000-0000-0000-0000-000000000099', 'Free', true, false);

-- Vorher: link_limit wie in 20261108090000_link_limits_by_plan.sql
\i supabase/migrations/20261108090000_link_limits_by_plan.sql
create temp table links_vorher as select p.plan, p.is_admin, public.link_limit(p.id) as n from public.profiles p;

\i supabase/migrations/20261209120000_creator_tarif.sql
-- Ein zweiter Lauf ändert nichts
\i supabase/migrations/20261209120000_creator_tarif.sql

-- Erwartete Grenzen je Tarif (MB bzw. Links), null = keine Grenze
do $$
declare
  r record; n int := 0; mb constant bigint := 1024 * 1024;
begin
  for r in
    select * from (values
      ('Free',         false, 0::bigint,  4::bigint,  5),
      ('Start',        false, 0,          4,          5),
      ('Plus',         false, 10,         4,          25),
      ('Pro',          false, 25,         8,          50),
      ('Ultra',        false, 60,         16,         100),
      ('Foundry',      false, 60,         16,         100),
      ('Creator',      false, 60,         16,         100),
      ('Enterprise',   false, 150,        32,         250),
      ('Enterprise+',  false, 150,        32,         250),
      ('Unbekannt',    false, 0,          4,          25),   -- bezahlt (is_premium), Tarif unbekannt
      ('Free',         true,  null,       null,       1000)   -- Admin
    ) v(plan, admin, video, animated, links)
  loop
    n := n + 1;
    if public.avatar_video_limit_bytes(r.plan, r.admin) is distinct from r.video * mb then
      raise exception 'avatar_video_limit_bytes(%, %): erwartet % MB, bekommen %', r.plan, r.admin, r.video,
        public.avatar_video_limit_bytes(r.plan, r.admin);
    end if;
    if public.banner_video_limit_bytes(r.plan, r.admin) is distinct from r.video * mb then
      raise exception 'banner_video_limit_bytes(%, %): erwartet % MB', r.plan, r.admin, r.video;
    end if;
    if public.avatar_animated_limit_bytes(r.plan, r.admin) is distinct from r.animated * mb then
      raise exception 'avatar_animated_limit_bytes(%, %): erwartet % MB, bekommen %', r.plan, r.admin, r.animated,
        public.avatar_animated_limit_bytes(r.plan, r.admin);
    end if;
    if (select public.link_limit(p.id) from public.profiles p where p.plan = r.plan and p.is_admin = r.admin) <> r.links then
      raise exception 'link_limit(%, admin %): erwartet %', r.plan, r.admin, r.links;
    end if;
  end loop;
  if n <> 11 then raise exception 'erwartet 11 geprüfte Zeilen, bekommen %', n; end if;
end $$;

-- Creator hat überall genau die Werte von Ultra
do $$
begin
  if public.avatar_video_limit_bytes('Creator', false) is distinct from public.avatar_video_limit_bytes('Ultra', false)
     or public.avatar_animated_limit_bytes('Creator', false) is distinct from public.avatar_animated_limit_bytes('Ultra', false)
     or public.banner_video_limit_bytes('Creator', false) is distinct from public.banner_video_limit_bytes('Ultra', false)
     or (select public.link_limit(id) from public.profiles where plan = 'Creator')
        <> (select public.link_limit(id) from public.profiles where plan = 'Ultra') then
    raise exception 'Creator muss dieselben Grenzen wie Ultra haben';
  end if;
end $$;

-- link_limit: nur Creator hat sich geändert (vorher 25 über is_premium, jetzt 100), alles andere wie vorher
do $$
declare n int;
begin
  select count(*) into n from links_vorher v
    join public.profiles p on p.plan = v.plan and p.is_admin = v.is_admin
   where public.link_limit(p.id) <> v.n;
  if n <> 1 then raise exception 'erwartet genau 1 geänderte Grenze (Creator), bekommen %', n; end if;
  if (select v.n from links_vorher v where v.plan = 'Creator') <> 25 then
    raise exception 'vor der Migration sollte Creator nur über is_premium 25 Links haben';
  end if;
end $$;

-- Wer mehr Links hat, behält sie (Grenze nie kleiner als die Anzahl)
insert into public.profile_links (user_id)
select '00000000-0000-0000-0000-000000000012'::uuid from generate_series(1, 120);
do $$
begin
  if (select plan from public.profiles where id = '00000000-0000-0000-0000-000000000012') <> 'Creator' then
    raise exception 'Testkonto 12 sollte Creator sein';
  end if;
  if public.link_limit('00000000-0000-0000-0000-000000000012') <> 120 then
    raise exception 'Creator mit 120 Links: erwartet 120';
  end if;
end $$;

-- link_limit ist nicht für anon und authenticated aufrufbar
do $$
begin
  if has_function_privilege('anon', 'public.link_limit(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.link_limit(uuid)', 'execute') then
    raise exception 'link_limit darf für anon/authenticated nicht ausführbar sein';
  end if;
end $$;

\echo 'creator_tarif: alle Prüfungen bestanden'
