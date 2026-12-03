-- Ohne Freischaltung (Migration 20261208120000_ohne_freischaltung.sql).
-- Geprüft wird: Kein Recht hängt mehr an status = 'approved'. Ein Konto, das bestätigt ist (E-Mail, Telefon oder
-- Apple/Google), nicht gesperrt, nicht abgelehnt und ab 16, darf alles – auch wenn sein Profil noch auf 'pending'
-- steht. Unter 16, gesperrt, abgelehnt und unbestätigt bleiben genauso ausgesperrt wie vorher. Keine
-- Benachrichtigung „freigeschaltet“ mehr, eigene Benachrichtigungen liest jedes Konto, purge_unconfirmed_accounts()
-- lässt bestätigte Konten ohne Geburtsdatum stehen. Die Migration läuft zweimal (idempotent).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/ohne_freischaltung.sql
\set ON_ERROR_STOP on
set datestyle = 'ISO, YMD';

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- ---------- Stubs: nur, was die Migration und ihre Grundlagen anfassen ----------
create schema auth;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create table auth.users (
  id uuid primary key, email text, phone text,
  email_confirmed_at timestamptz, phone_confirmed_at timestamptz, last_sign_in_at timestamptz,
  confirmation_sent_at timestamptz, created_at timestamptz not null default now(),
  raw_app_meta_data jsonb not null default '{}'::jsonb
);
create table auth.identities (user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null, provider_id text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  name          text not null default '', headline text, about text, phase text, category text,
  offer text, seek text, linkedin text, instagram text, website text,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  banned        boolean not null default false,
  banned_until  timestamptz,
  is_admin      boolean not null default false,
  is_public     boolean not null default true,
  is_verified   boolean not null default false,
  is_beta_tester boolean not null default false,
  is_premium    boolean not null default false,
  plan          text not null default 'Start',
  review_locked boolean not null default false,
  avatar_path   text, banner_path text,
  created_at    timestamptz not null default now()
);
alter table public.profiles enable row level security;
grant select on public.profiles to anon, authenticated;

create table public.member_birthdates (
  id uuid primary key references public.profiles (id) on delete cascade,
  birthdate date not null, set_at timestamptz not null default now()
);
revoke all on public.member_birthdates from anon, authenticated;

create table public.waitlist_cards (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  handle text, name text, role text, level text, skills text[], hours text, mode text,
  city text not null default '', -- wie in Produktion: not null default ''
  looking text, pitch text, link text not null default '', design jsonb, is_public boolean not null default false,
  lang text, page jsonb, page_views integer not null default 0,
  created_at timestamptz not null default now()
);
create table public.profile_links (id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text,
  icon text, position integer not null default 0, active boolean not null default true, created_at timestamptz not null default now());

-- wie in 20261103180000_website_ban.sql
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;
revoke execute on function public.ban_active(boolean, timestamptz) from public;
grant execute on function public.ban_active(boolean, timestamptz) to anon, authenticated;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
$$;
create function public.beta_application_required() returns boolean language sql stable as $$ select false $$;
-- Stichtag fest, damit "Bestandskonto" (vorher angelegt) und "neues Konto" (danach) klar sind.
create function public.age_check_start() returns timestamptz language sql immutable as $$ select timestamptz '2026-11-13 00:00:00+00' $$;
-- wie in 20261117120000_age_ok_known_birthdate.sql
create function public.age_ok(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_id is not null and case
    when exists (select 1 from public.member_birthdates b where b.id = p_id)
      then exists (select 1 from public.member_birthdates b where b.id = p_id
                    and b.birthdate <= (current_date - interval '16 years')::date)
    else exists (select 1 from public.profiles p
                  where p.id = p_id and p.created_at < public.age_check_start())
  end;
$$;
revoke execute on function public.age_ok(uuid) from public, anon, authenticated;
-- wie in 20261113140000_age_gate_publishing.sql (Stand vor der Migration)
create function public.is_active_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
     where p.id = auth.uid() and p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until)
       and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
       and public.age_ok(p.id)
  ) and not public.beta_application_required();
$$;
grant execute on function public.is_active_member() to anon, authenticated;
-- wie in 20261118120000_altersgrenze_schliessen.sql (Stand vor der Migration)
create function public.is_approved_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                  where id = auth.uid() and status = 'approved'
                    and not public.ban_active(banned, banned_until)
                    and public.age_ok(id));
$$;
grant execute on function public.is_approved_member() to anon, authenticated;

-- "Profile lesen" und has_public_card() werden GELADEN.
\i supabase/migrations/20261127150000_profile_public_with_card.sql
-- wie in 20261118120000_altersgrenze_schliessen.sql
create policy "Profile lesen (angemeldet)" on public.profiles
  for select to authenticated
  using (not public.ban_active(banned, banned_until) and status = 'approved'
         and (select public.is_active_member()));

-- Nachrichten (Spalten wie 003_community.sql, nur die nötigen)
create table public.messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '', read_at timestamptz, created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
grant select, insert (sender_id, recipient_id, body) on public.messages to authenticated;
-- wie in 20261118140000_altersgrenze_nachziehen.sql (Stand vor der Migration)
create policy "Nachrichten senden" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and recipient_id <> (select auth.uid())
    and (select public.is_active_member())
    and exists (select 1 from public.profiles p where p.id = recipient_id and p.status = 'approved')
  );
create policy "Eigene Nachrichten lesen" on public.messages for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create table public.posts (id bigint primary key, author_id uuid references public.profiles (id));
create table public.post_comments (id bigint primary key, post_id bigint references public.posts (id) on delete cascade, author_id uuid);

-- Benachrichtigungen, Treffen, „freigeschaltet“-Hinweis, Xchange, Aufräumen: werden GELADEN.
\i supabase/004_notifications.sql
\i supabase/migrations/20261028190000_approved_notification.sql
-- Trigger wie in 20261105110000_auto_approve_profiles.sql (feuert auch bei Statuswechsel durch die Automatik)
drop trigger if exists notification_after_approval on public.profiles;
create trigger notification_after_approval after update on public.profiles
  for each row when (new.status = 'approved' and old.status is distinct from 'approved')
  execute function public.notify_profile_approved();
\i supabase/006_events.sql
create table public.xchange_bot_keys (key_hash text primary key, label text);
create table public.xchange_app_links (discord_id text primary key, profile_id uuid references public.profiles (id) on delete cascade);
insert into public.xchange_bot_keys (key_hash, label)
values (encode(sha256(convert_to('test-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test');
\i supabase/migrations/20261202140000_xchange_plans_account.sql
\i supabase/migrations/20261127120000_unbestaetigte_konten.sql
-- Automatik und profile_review_problem() (mit Apple/Google) werden GELADEN.
\i supabase/migrations/20261127170000_ohne_freischaltung_alle_karten.sql
-- card_contact_hidden(), get_member_cards() und get_public_card() werden GELADEN.
\i supabase/migrations/20261204120000_karten_kontakt_unter_18.sql

-- Profil-Symbole: nur die Hilfsfunktionen, auf die avatar_item_unlocked_by() baut (20261115120000).
create function public.avatar_items() returns table (item text, tier int) language sql stable as $$
  values ('basis', 1), ('voll', 2) $$;
create function public.avatar_profile_min(p text) returns integer language sql immutable as $$ select 1 $$;
create function public.avatar_field_filled(p text, p_min integer) returns boolean language sql immutable as $$
  select char_length(btrim(coalesce(p, ''))) >= p_min $$;
-- wie in 20261115120000_avatar_items.sql (Stand vor der Migration)
create function public.avatar_item_unlocked_by(
  p_status text, p_headline text, p_about text, p_offer text, p_seek text,
  p_linkedin text, p_website text, p_item text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.avatar_items() a
    where a.item = p_item and (
         (a.tier = 1 and p_status = 'approved')
      or (a.tier = 2 and p_status = 'approved'
          and public.avatar_field_filled(p_headline, public.avatar_profile_min('headline'))
          and public.avatar_field_filled(p_about, public.avatar_profile_min('about'))
          and (public.avatar_field_filled(p_offer, public.avatar_profile_min('offer'))
            or public.avatar_field_filled(p_seek, public.avatar_profile_min('seek')))
          and (public.avatar_field_filled(p_linkedin, public.avatar_profile_min('linkedin'))
            or public.avatar_field_filled(p_website, public.avatar_profile_min('website'))))));
$$;

-- ---------- Konten ----------
-- 01 alt      Bestandskonto vor dem Stichtag, ohne Datum, approved, bestätigt     → aktiv
-- 02 wartend  ab 16, bestätigt, Profil steht (noch) auf pending                  → aktiv (der Kern dieser Migration)
-- 03 jung     Datum unter 16, bestätigt, pending                                  → nicht aktiv
-- 04 ohne     neues Konto, bestätigt, kein Datum, pending                         → nicht aktiv (Datum fehlt)
-- 05 gesperrt ab 16, approved, gesperrt                                           → nicht aktiv
-- 06 abgel.   ab 16, bestätigt, rejected                                          → nicht aktiv
-- 07 google   ab 16, keine bestätigte Adresse, Anmeldung über Google, pending     → aktiv
-- 08 offen    unbestätigt, nie angemeldet, alt                                    → nicht aktiv, wird aufgeräumt
-- 09 bestät.  bestätigt, nie angemeldet, alt, kein Datum, pending                 → nicht aktiv, bleibt stehen
-- 0a bestät.  ab 16, E-Mail wird erst nach der Migration bestätigt                → danach aktiv, ohne Hinweis
-- 0b 17       17 Jahre, bestätigt, approved, öffentliche Karte                    → aktiv; für angemeldete Nicht-Mitglieder verborgen
insert into auth.users (id, email, email_confirmed_at, confirmation_sent_at, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'alt@example.com',      now(), null, '2026-10-01'),
  ('00000000-0000-0000-0000-000000000002', 'wartend@example.com',  now(), null, now()),
  ('00000000-0000-0000-0000-000000000003', 'jung@example.com',     now(), null, now()),
  ('00000000-0000-0000-0000-000000000004', 'ohne@example.com',     now(), null, now()),
  ('00000000-0000-0000-0000-000000000005', 'gesperrt@example.com', now(), null, now()),
  ('00000000-0000-0000-0000-000000000006', 'abgelehnt@example.com', now(), null, now()),
  ('00000000-0000-0000-0000-000000000007', 'google@example.com',   null,  null, now()),
  ('00000000-0000-0000-0000-000000000008', 'offen@example.com',    null,  now() - interval '3 days', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000009', 'bestaetigt@example.com', now(), now() - interval '3 days', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000000a', 'spaet@example.com',    null,  now(), now()),
  ('00000000-0000-0000-0000-00000000000b', 'siebzehn@example.com', now(), null, now());
insert into auth.identities (user_id, provider, provider_id) values
  ('00000000-0000-0000-0000-000000000007', 'google', 'g-7'),
  ('00000000-0000-0000-0000-000000000002', 'discord', 'd-2'),
  ('00000000-0000-0000-0000-000000000003', 'discord', 'd-3'),
  ('00000000-0000-0000-0000-000000000005', 'discord', 'd-5'),
  ('00000000-0000-0000-0000-000000000006', 'discord', 'd-6');
-- Ohne Trigger, damit jeder Status genau so steht wie angegeben (die Automatik würde 02 und 07 sonst sofort freischalten).
set session_replication_role = replica;
insert into public.profiles (id, name, status, banned, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'Alt',       'approved', false, '2026-10-01'),
  ('00000000-0000-0000-0000-000000000002', 'Wartend',   'pending',  false, now()),
  ('00000000-0000-0000-0000-000000000003', 'Jung',      'pending',  false, now()),
  ('00000000-0000-0000-0000-000000000004', 'Ohne',      'pending',  false, now()),
  ('00000000-0000-0000-0000-000000000005', 'Gesperrt',  'approved', true,  now()),
  ('00000000-0000-0000-0000-000000000006', 'Abgelehnt', 'rejected', false, now()),
  ('00000000-0000-0000-0000-000000000007', 'Google',    'pending',  false, now()),
  ('00000000-0000-0000-0000-000000000008', '',          'pending',  false, now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000000009', '',          'pending',  false, now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000000a', 'Spät',      'pending',  false, now()),
  ('00000000-0000-0000-0000-00000000000b', 'Siebzehn',  'approved', false, now());
insert into public.member_birthdates (id, birthdate) values
  ('00000000-0000-0000-0000-000000000002', '2000-01-01'),
  ('00000000-0000-0000-0000-000000000003', (current_date - interval '15 years')::date),
  ('00000000-0000-0000-0000-000000000005', '2000-01-01'),
  ('00000000-0000-0000-0000-000000000006', '2000-01-01'),
  ('00000000-0000-0000-0000-000000000007', '2000-01-01'),
  ('00000000-0000-0000-0000-00000000000a', '2000-01-01'),
  ('00000000-0000-0000-0000-00000000000b', (current_date - interval '17 years')::date);
insert into public.waitlist_cards (user_id, handle, is_public, city, link) values ('00000000-0000-0000-0000-00000000000b', 'siebzehn', true, 'Regensburg', 'https://example.com');
update public.profiles set linkedin = 'https://linkedin.com/in/siebzehn' where id = '00000000-0000-0000-0000-00000000000b';
-- Volljährige Karte ohne Stadt und ohne Link: Vergleichsfall für die Maskierung
insert into public.waitlist_cards (user_id, handle, is_public) values ('00000000-0000-0000-0000-000000000001', 'altkonto', true);
set session_replication_role = origin;

-- ---------- Prüfhilfen ----------
create function public.test_check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FEHLER: %', msg; end if;
end $$;
create function public.test_as(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(uid, ''), false) $$;
grant execute on function public.test_check(boolean, text), public.test_as(text) to anon, authenticated;

-- Vorher (Beleg für die Lücke): 02 ist ab 16 und bestätigt, darf aber nichts, weil das Profil auf pending steht.
set role authenticated;
select public.test_as('00000000-0000-0000-0000-000000000002');
select public.test_check(not public.is_approved_member(), 'vorher: pending ist kein Mitglied');
reset role;

-- ---------- Migration, zweimal ----------
\i supabase/migrations/20261208120000_ohne_freischaltung.sql
\i supabase/migrations/20261208120000_ohne_freischaltung.sql

-- a) Bestand: wartende Profile, denen nichts fehlt, sind approved; die anderen bleiben, wie sie sind.
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000002') = 'approved', 'a: 02 approved');
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000007') = 'approved', 'a: 07 (Google) approved');
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000003') = 'pending',  'a: 03 (unter 16) bleibt pending');
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000004') = 'pending',  'a: 04 (ohne Datum) bleibt pending');
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-000000000006') = 'rejected', 'a: 06 bleibt rejected');
select public.test_check(not exists (select 1 from public.notifications where kind = 'approved'), 'a: keine Freischaltungs-Benachrichtigung');

-- Ab hier steht 02 wieder auf pending: Kein Recht darf mehr daran hängen.
set session_replication_role = replica;
update public.profiles set status = 'pending' where id = '00000000-0000-0000-0000-000000000002';
set session_replication_role = origin;

-- b) Aktives Mitglied, je Konto
set role authenticated;
do $$
declare
  r record;
begin
  for r in select * from (values
      ('00000000-0000-0000-0000-000000000001', true),  ('00000000-0000-0000-0000-000000000002', true),
      ('00000000-0000-0000-0000-000000000003', false), ('00000000-0000-0000-0000-000000000004', false),
      ('00000000-0000-0000-0000-000000000005', false), ('00000000-0000-0000-0000-000000000006', false),
      ('00000000-0000-0000-0000-000000000007', true),  ('00000000-0000-0000-0000-000000000008', false),
      ('00000000-0000-0000-0000-000000000009', false), ('00000000-0000-0000-0000-00000000000b', true)) v(uid, want) loop
    perform public.test_as(r.uid);
    perform public.test_check(public.is_active_member() = r.want, format('b: is_active_member %s = %s', r.uid, r.want));
    perform public.test_check(public.is_approved_member() = r.want, format('b: is_approved_member %s = %s', r.uid, r.want));
    perform public.test_check(private.member_active(r.uid::uuid) = r.want, format('b: member_active %s = %s', r.uid, r.want));
  end loop;
end $$;

-- c) Profile lesen: angemeldet und als Gast sieht man genau die aktiven Konten (und sich selbst)
select public.test_as('00000000-0000-0000-0000-000000000001');
select public.test_check((select array_agg(name order by name) from public.profiles) = array['Alt', 'Google', 'Siebzehn', 'Wartend'],
  'c: Mitglied sieht genau die aktiven Profile');
select public.test_as('00000000-0000-0000-0000-000000000003');
select public.test_check((select array_agg(name order by name) from public.profiles) = array['Jung'],
  'c: unter 16 sieht nur das eigene Profil');
select public.test_as('00000000-0000-0000-0000-000000000004');
select public.test_check((select array_agg(name order by name) from public.profiles) = array['Ohne'],
  'c: ohne Geburtsdatum nur das eigene Profil – kein Vergleich mit der Gast-Ansicht verrät ein Alter');
select public.test_check((public.get_public_card('siebzehn')->>'city') = ''
                         and (public.get_public_card('siebzehn')->>'link') = ''
                         and (public.get_public_card('siebzehn')->'profile'->>'linkedin') = '',
  'c: get_public_card maskiert unter 18 für nicht aktive Angemeldete mit leerem Text');
select public.test_check((select bool_and(e->>'city' = '' and e->>'link' = '')
                            from jsonb_array_elements(public.get_member_cards()) e where e->>'handle' = 'siebzehn'),
  'c: get_member_cards maskiert unter 18 für nicht aktive Angemeldete mit leerem Text');
select public.test_check(
  (select jsonb_build_object('city', e->'city', 'link', e->'link') from jsonb_array_elements(public.get_member_cards()) e where e->>'handle' = 'siebzehn')
  = (select jsonb_build_object('city', e->'city', 'link', e->'link') from jsonb_array_elements(public.get_member_cards()) e where e->>'handle' = 'altkonto')
  and jsonb_build_object('city', public.get_public_card('siebzehn')->'city', 'link', public.get_public_card('siebzehn')->'link')
    = jsonb_build_object('city', public.get_public_card('altkonto')->'city', 'link', public.get_public_card('altkonto')->'link'),
  'c: maskierte Karte nicht von volljähriger Karte ohne Stadt/Link unterscheidbar');
select public.test_as('00000000-0000-0000-0000-000000000001');
select public.test_check((public.get_public_card('siebzehn')->>'city') = 'Regensburg'
                         and (public.get_public_card('siebzehn')->'profile'->>'linkedin') <> '',
  'c: aktive Mitglieder sehen Stadt und Links');
reset role;
set role anon;
select public.test_as(null);
select public.test_check((select array_agg(name order by name) from public.profiles) = array['Alt', 'Google', 'Siebzehn', 'Wartend'],
  'c: Gast sieht genau die aktiven Profile (Kontaktspalten sind für anon ohnehin gesperrt)');
select public.test_check((public.get_public_card('siebzehn')->>'city') = ''
  and (public.get_public_card('siebzehn')->'city') = (public.get_public_card('altkonto')->'city'),
  'c: Gast: get_public_card maskiert, nicht von leerer Stadt unterscheidbar');
select public.test_check(to_regprocedure('public.member_active(uuid)') is null, 'c: member_active liegt nicht im ausgelieferten Schema public');
select public.test_check(not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
  where p.oid = 'public.is_approved_member()'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'),
  'c: is_approved_member nicht mehr für PUBLIC');
do $$ begin
  begin
    perform public.age_ok('00000000-0000-0000-0000-000000000003');
    raise exception 'FEHLER: c: age_ok für anon aufrufbar';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- d) Nachrichten: an aktive Konten ja (auch an pending 02), an unter 16, gesperrt, abgelehnt, ohne Datum nein
set role authenticated;
select public.test_as('00000000-0000-0000-0000-000000000001');
insert into public.messages (sender_id, recipient_id, body) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'Hallo');
insert into public.messages (sender_id, recipient_id, body) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', 'Hallo');
do $$
declare t text;
begin
  foreach t in array array['00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004',
                           '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000006'] loop
    begin
      insert into public.messages (sender_id, recipient_id, body) values (auth.uid(), t::uuid, 'Hallo');
      raise exception 'FEHLER: d: Nachricht an % angenommen', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
select public.test_as('00000000-0000-0000-0000-000000000004');
do $$ begin
  begin
    insert into public.messages (sender_id, recipient_id, body) values (auth.uid(), '00000000-0000-0000-0000-000000000001', 'Hallo');
    raise exception 'FEHLER: d: ohne Datum darf schreiben';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- e) Eigene Benachrichtigungen liest jedes Konto, fremde keins
insert into public.messages (sender_id, recipient_id, body) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'direkt');
set role authenticated;
select public.test_as('00000000-0000-0000-0000-000000000003');
select public.test_check((select count(*) from public.notifications) = 1, 'e: unter 16 liest die eigene Benachrichtigung');
update public.notifications set read_at = now();
select public.test_check((select count(*) from public.notifications where read_at is not null) = 1, 'e: eigene als gelesen markieren');
select public.test_as('00000000-0000-0000-0000-000000000002');
select public.test_check((select count(*) from public.notifications) = 1, 'e: 02 (pending) liest nur die eigene');
reset role;

-- f) Kommentar-Hinweis nur an aktive Autoren
insert into public.posts values (1, '00000000-0000-0000-0000-000000000002'), (2, '00000000-0000-0000-0000-000000000003');
insert into public.post_comments values (1, 1, '00000000-0000-0000-0000-000000000001'), (2, 2, '00000000-0000-0000-0000-000000000001');
select public.test_check((select count(*) from public.notifications where kind = 'comment' and recipient_id = '00000000-0000-0000-0000-000000000002') = 1, 'f: Hinweis an 02');
select public.test_check(not exists (select 1 from public.notifications where kind = 'comment' and recipient_id = '00000000-0000-0000-0000-000000000003'), 'f: kein Hinweis an unter 16');

-- g) Treffen: zusagen als aktives Mitglied, die Meldung spricht nicht mehr von Freigabe
insert into public.events (title, starts_at, place, is_public) values ('Treffen', now() + interval '7 days', 'Regensburg', false);
set role authenticated;
select public.test_as('00000000-0000-0000-0000-000000000002');
select public.set_event_attendance((select id from public.events limit 1), true);
select public.test_check((select count(*) from public.events) = 1, 'g: 02 sieht das interne Treffen');
select public.test_as('00000000-0000-0000-0000-000000000004');
select public.test_check((select count(*) from public.events) = 0, 'g: ohne Datum sieht das interne Treffen nicht');
do $$ begin
  begin
    perform public.set_event_attendance((select 1::bigint), true);
    raise exception 'FEHLER: g: ohne Datum darf zusagen';
  exception when raise_exception then
    if sqlerrm like 'FEHLER%' or sqlerrm ilike '%freigabe%' or sqlerrm not like '%ab 16%' then raise; end if;
  end;
end $$;
reset role;

-- h) Xchange: Konto-Kennung nur für aktive Mitglieder (02 trotz pending)
select public.test_check((select account is not null from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen', array['d-2']) ), 'h: 02 bekommt eine Kennung');
select public.test_check((select bool_and(account is null) from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen', array['d-3', 'd-5', 'd-6'])), 'h: unter 16, gesperrt, abgelehnt ohne Kennung');
select public.test_check((select count(*) from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen', array['d-3', 'd-5', 'd-6'])) = 3, 'h: Tarif kommt weiter für alle');

-- i) Was dem eigenen Konto fehlt
set role authenticated;
select public.test_as('00000000-0000-0000-0000-000000000003');
select public.test_check((select problem from public.my_profile_review()) = 'underage', 'i: unter 16 = underage');
select public.test_as('00000000-0000-0000-0000-000000000004');
select public.test_check((select problem from public.my_profile_review()) = 'birthdate', 'i: ohne Datum = birthdate');
select public.test_as('00000000-0000-0000-0000-000000000002');
select public.test_check((select problem from public.my_profile_review()) is null, 'i: 02 = nichts');
reset role;

-- j) Profil-Symbole
select public.test_check(public.avatar_item_unlocked_by('pending', '', '', '', '', '', '', 'basis'), 'j: Basis-Symbol auch bei pending');
select public.test_check(not public.avatar_item_unlocked_by('rejected', '', '', '', '', '', '', 'basis'), 'j: abgelehnt ohne Symbol');
select public.test_check(public.avatar_item_unlocked_by('pending', 'x', 'x', 'x', '', '', 'x', 'voll'), 'j: Stufe 2 mit vollem Profil');

-- k) Bestätigung nach der Migration: Automatik schaltet weiter, ohne Benachrichtigung
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000a';
select public.test_check((select status from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'approved', 'k: Automatik nach Bestätigung');
select public.test_check(not exists (select 1 from public.notifications where kind = 'approved'), 'k: weiter keine Freischaltungs-Benachrichtigung');

-- l) Aufräumen löscht nur unbestätigte Konten
select public.purge_unconfirmed_accounts();
select public.test_check(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000008'), 'l: unbestätigt gelöscht');
select public.test_check(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000009'), 'l: bestätigt ohne Datum bleibt');
select public.test_check(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000004'), 'l: 04 bleibt');

select 'ohne_freischaltung ok' as ergebnis;
