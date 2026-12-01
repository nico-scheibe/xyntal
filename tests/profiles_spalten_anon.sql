-- anon liest von profiles nur die öffentlichen Spalten (Migration 20261202120000_profiles_spalten_anon.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/profiles_spalten_anon.sql
--
-- Nachgebaut, nicht Teil der Migration unter Test: Rollen anon/authenticated, die Tabelle profiles mit den
--   24 Spalten der laufenden Datenbank, die Rechte aus 20261117140000_profiles_grants_zurueck.sql (Ausgangslage)
--   und eine Tabelle posts mit einer Policy, die wie "Xyntal Profilbilder lesen" in profiles nachschlägt.
--   RLS auf profiles ist vereinfacht (alle Zeilen lesbar): Geprüft werden Spaltenrechte, nicht die Zeilenregel.
--
-- Geprüft wird, jede Zusage mit Gegenprobe:
--   V)  Vorher: anon liest select * und is_admin (die Lücke ist belegt).
--   a)  anon: select * scheitert mit 42501.
--   b)  anon: jede der 7 internen Spalten einzeln scheitert mit 42501.
--   c)  anon: die 17 freigegebenen Spalten zusammen sind lesbar, Filter auf status und Sortierung nach created_at auch.
--   d)  anon: Policy einer anderen Tabelle, die profiles.avatar_path liest, läuft weiter.
--   e)  authenticated: select * und die internen Spalten bleiben lesbar (unverändert).
--   f)  Schreibrechte unverändert: anon hat keins, authenticated weiter update (name), nicht update (is_admin).
--   g)  Mit Spalte avatar_item: nach erneutem Lauf für anon lesbar. Eine neue Spalte ohne Freigabe bleibt gesperrt.
--   h)  Selbstprüfung: Ist eine interne Spalte über PUBLIC lesbar, bricht die Migration ab.
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public to anon, authenticated;

create table public.profiles (
  id uuid primary key, name text not null default '', headline text not null default '', about text not null default '',
  phase text, category text, offer text, seek text, linkedin text, instagram text, website text,
  avatar_path text, banner_path text, is_public boolean not null default true, status text not null default 'pending',
  created_at timestamptz not null default now(), is_verified boolean not null default false,
  is_admin boolean not null default false, is_premium boolean not null default false, plan text,
  is_beta_tester boolean not null default false, banned boolean not null default false, banned_until timestamptz,
  review_locked boolean not null default false);
alter table public.profiles enable row level security;
create policy "Profile lesen" on public.profiles for select to anon, authenticated using (not banned);
create policy "Eigenes Profil bearbeiten" on public.profiles for update to authenticated using (true) with check (true);

-- Ausgangslage wie nach 20261117140000_profiles_grants_zurueck.sql
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public,
              avatar_path, banner_path) on public.profiles to authenticated;

create table public.posts (id int primary key, avatar text);
alter table public.posts enable row level security;
grant select on public.posts to anon, authenticated;
create policy "Posts lesen" on public.posts for select to anon, authenticated
  using (exists (select 1 from public.profiles p where p.avatar_path = posts.avatar));

insert into public.profiles (id, name, avatar_path, status, is_admin, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'Ada', 'a/1.jpg', 'approved', true, now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000002', 'Ben', 'b/2.jpg', 'approved', false, now() - interval '1 day'),
  ('00000000-0000-0000-0000-000000000003', 'Cem', null, 'rejected', false, now());
insert into public.posts values (1, 'a/1.jpg'), (2, 'niemand.jpg');

-- Erwartet 42501 für die Abfrage q als Rolle r; alles andere ist ein Fehler.
create function pg_temp.denied(r text, q text) returns void language plpgsql as $$
begin
  execute format('set local role %I', r);
  begin
    execute q;
  exception when insufficient_privilege then
    reset role;
    return;
  end;
  reset role;
  raise exception 'erwartet 42501, lief aber durch: [%] %', r, q;
end $$;

-- V) Vorher
set role anon;
do $$ begin
  assert (select count(*) from (select * from public.profiles) t) = 3, 'V: anon liest vorher select *';
  assert (select count(*) from public.profiles where is_admin) = 1, 'V: anon liest vorher is_admin';
end $$;
reset role;

\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
-- zweimal ausführbar
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql

-- a) + b)
select pg_temp.denied('anon', 'select * from public.profiles');
select pg_temp.denied('anon', format('select %I from public.profiles', c))
  from unnest(array['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked']) c;
select pg_temp.denied('anon', 'select id from public.profiles where is_admin');
select pg_temp.denied('anon', 'select id from public.profiles order by banned_until');

-- c) + d)
set role anon;
do $$
declare n int; first_name text;
begin
  select count(*) into n from (
    select id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website,
           avatar_path, banner_path, is_public, status, created_at, is_verified
      from public.profiles) t;
  assert n = 3, 'c: anon liest die 17 freigegebenen Spalten';
  select name into first_name from (
    select id, name, avatar_path from public.profiles where status <> 'rejected' order by created_at desc limit 1) t;
  assert first_name = 'Ben', 'c: Abfrage der Mitgliederseite (Filter status, Sortierung created_at)';
  assert (select array_agg(id order by id) from public.posts) = array[1], 'd: Policy einer anderen Tabelle liest avatar_path';
end $$;
reset role;

-- e)
set role authenticated;
do $$ begin
  assert (select count(*) from (select * from public.profiles) t) = 3, 'e: authenticated liest select *';
  assert (select count(*) from public.profiles
           where is_admin and not is_premium and plan is null and not is_beta_tester
             and not banned and banned_until is null and not review_locked) = 1, 'e: authenticated liest die internen Spalten';
end $$;
reset role;

-- f)
do $$ begin
  assert not has_table_privilege('anon', 'public.profiles', 'insert, update, delete, truncate'), 'f: anon schreibt nicht';
  assert not has_any_column_privilege('anon', 'public.profiles', 'insert, update'), 'f: anon schreibt keine Spalte';
  assert has_column_privilege('authenticated', 'public.profiles', 'name', 'update'), 'f: authenticated ändert name';
  assert not has_column_privilege('authenticated', 'public.profiles', 'is_admin', 'update'), 'f: authenticated ändert is_admin nicht';
  assert has_table_privilege('authenticated', 'public.profiles', 'select'), 'f: authenticated liest die Tabelle';
end $$;

-- g)
alter table public.profiles add column avatar_item text, add column neu_intern text;
select pg_temp.denied('anon', 'select avatar_item from public.profiles');
select pg_temp.denied('anon', 'select neu_intern from public.profiles');
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
set role anon;
do $$ begin
  assert (select count(*) from (select avatar_item from public.profiles) t) = 3, 'g: avatar_item nach erneutem Lauf lesbar';
end $$;
reset role;
select pg_temp.denied('anon', 'select neu_intern from public.profiles');

-- h) Die Migration ist eine eigene Transaktion (begin/commit); der Abbruch wird deshalb über das Ergebnis geprüft:
--    Nach dem gescheiterten Lauf steht weiter das Recht an PUBLIC da, und der Fehler stammt aus der Selbstprüfung.
--    Das Recht auf plan, direkt an anon erteilt, hätte der revoke der Migration entfernt. Es steht nach dem
--    gescheiterten Lauf noch da, also ist die ganze Migration zurückgerollt. Der erwartete Fehler erscheint in der Ausgabe.
grant select (is_admin) on public.profiles to public;
grant select (plan) on public.profiles to anon;
\set ON_ERROR_STOP off
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\set ON_ERROR_STOP on
do $$ begin
  assert has_column_privilege('anon', 'public.profiles', 'is_admin', 'select'), 'h: Recht über PUBLIC steht noch';
  assert has_column_privilege('anon', 'public.profiles', 'plan', 'select'), 'h: abgebrochene Migration hat nichts geändert';
end $$;
revoke select (is_admin) on public.profiles from public;
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
select pg_temp.denied('anon', 'select is_admin from public.profiles');
select pg_temp.denied('anon', 'select plan from public.profiles');

select 'profiles_spalten_anon: alle Prüfungen bestanden' as ergebnis;
