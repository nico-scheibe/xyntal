-- Geschenktes Abo als Benachrichtigung (Migration 20261212120000_abo_geschenk_hinweis.sql).
-- Geprüft wird: service_notify_plan_gift() legt genau einen Hinweis der Art 'plan_gift' an, meldet ein unbekanntes
-- Profil mit false, lehnt ungültige Angaben ab und ist nur für service_role aufrufbar (Rechte UND JWT-Rolle).
-- Der Empfänger liest den Hinweis mit Tarif, Tagen und Enddatum, andere nicht. Die Migration läuft zweimal.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/abo_geschenk_hinweis.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- ---------- Stubs: nur, was die Migration anfasst ----------
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
grant usage on schema auth, public to anon, authenticated, service_role;
create table public.profiles (id uuid primary key);
create table public.messages (id bigint primary key);
create table public.posts (id bigint primary key);
create table public.post_comments (id bigint primary key);
create table public.notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  sender_id uuid references public.profiles(id) on delete set null,
  message_id bigint unique references public.messages(id) on delete cascade,
  comment_id bigint unique references public.post_comments(id) on delete cascade,
  post_id bigint references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_kind_check check (kind in ('message', 'comment', 'approved'))
);
alter table public.notifications enable row level security;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "Eigene Hinweise lesen" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
-- wie in 20261209150000_geburtsdatum_aus_app.sql
create function public.service_caller_ok()
returns boolean language sql stable set search_path = '' as $$
  select case
    when coalesce(auth.role(), '') <> '' then auth.role() = 'service_role'
    else session_user = 'postgres' or exists (select 1 from pg_catalog.pg_roles r where r.rolname = session_user and r.rolsuper)
  end;
$$;

\i supabase/migrations/20261212120000_abo_geschenk_hinweis.sql
\i supabase/migrations/20261212120000_abo_geschenk_hinweis.sql

insert into public.profiles values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');

-- ---------- Dienstschlüssel: anlegen, unbekanntes Profil, ungültige Angaben ----------
set role service_role;
select set_config('request.jwt.claim.role', 'service_role', false);
do $$ begin
  if not public.service_notify_plan_gift('00000000-0000-0000-0000-000000000001', 'Pro', 30, '2027-01-04T18:45:00Z') then
    raise exception 'Hinweis nicht angelegt';
  end if;
  if public.service_notify_plan_gift('00000000-0000-0000-0000-000000000009', 'Pro', 30, null) then
    raise exception 'Unbekanntes Profil angenommen';
  end if;
  begin perform public.service_notify_plan_gift('00000000-0000-0000-0000-000000000001', ' ', 30, null); raise exception 'Leerer Tarif angenommen';
  exception when invalid_parameter_value then null; end;
  begin perform public.service_notify_plan_gift('00000000-0000-0000-0000-000000000001', 'Pro', 0, null); raise exception '0 Tage angenommen';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

-- ---------- Mitglieder: lesen nur das Eigene, rufen die Funktion nicht auf ----------
set role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin
  if (select count(*) from public.notifications where kind = 'plan_gift' and plan = 'Pro' and days = 30
        and ends_at = '2027-01-04T18:45:00Z' and read_at is null) <> 1 then
    raise exception 'Empfänger sieht den Hinweis nicht';
  end if;
  begin perform public.service_notify_plan_gift('00000000-0000-0000-0000-000000000001', 'Ultra', 3650, null); raise exception 'Mitglied darf aufrufen';
  exception when insufficient_privilege then null; end;
  begin insert into public.notifications (recipient_id, kind, plan, days) values (auth.uid(), 'plan_gift', 'Ultra', 30); raise exception 'Insert erlaubt';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
do $$ begin if (select count(*) from public.notifications) <> 0 then raise exception 'Fremder Hinweis sichtbar'; end if; end $$;
reset role;
select set_config('request.jwt.claim.role', '', false);

-- ---------- Prüfregel: plan_gift braucht Tarif und Tage ----------
do $$ begin
  begin insert into public.notifications (recipient_id, kind) values ('00000000-0000-0000-0000-000000000001', 'plan_gift'); raise exception 'plan_gift ohne Tarif angenommen';
  exception when check_violation then null; end;
end $$;
select 'PASS: plan_gift anlegen, Rechte, Isolation, Prüfregel' as result;
