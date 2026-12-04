-- anon liest von profiles nur sieben Spalten (Migration 20261202120000_profiles_spalten_anon.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/profiles_spalten_anon.sql
-- Ohne laufendes Postgres: eigenen Wegwerf-Cluster starten (initdb --locale=C, LC_ALL=C; bei langem Pfad
--   TCP-Port statt Unix-Socket: -c listen_addresses=127.0.0.1 -c unix_socket_directories='').
--
-- Nachgebaut, nicht Teil der Migration unter Test: Rollen anon/authenticated, die Tabelle profiles mit den
--   24 Spalten der laufenden Datenbank, die Rechte aus 20261117140000_profiles_grants_zurueck.sql (Ausgangslage)
--   und eine Tabelle objects mit zwei Policies, die wie "Xyntal Profilbilder lesen" und "Xyntal Banner lesen"
--   (storage.objects) mit den Rechten des Aufrufers in profiles nachschlagen.
--   "Profile lesen" ist vereinfacht, nutzt aber wie das Original gesperrte Spalten (is_public, banned):
--   Geprüft werden Spaltenrechte, nicht die Zeilenregel.
--
-- Geprüft wird, jede Zusage mit Gegenprobe:
--   V)  Vorher: anon liest select *, is_admin und about (die Lücke ist belegt).
--   a)  anon: select * scheitert mit 42501.
--   b)  anon: jede der 17 gesperrten Spalten einzeln scheitert mit 42501 (die 7 internen, dazu about, phase,
--       category, offer, seek, linkedin, instagram, website, is_public, is_verified), auch als Filter oder Sortierung.
--   c)  anon: die 7 freigegebenen Spalten sind lesbar; die Abfragen von /mitglieder und der Community-Einbettung laufen.
--       Die Zeilenregel wirkt weiter, obwohl sie gesperrte Spalten nutzt (das gesperrte Profil fehlt).
--   d)  anon: Lesepfad der Storage-Policies (avatar_path, banner_path) läuft weiter; Gegenprobe: fremder Pfad bleibt verborgen.
--   e)  authenticated: select * und alle Spalten bleiben lesbar (unverändert).
--   f)  Schreibrechte: anon hat keins (Tabelle und Spalten); authenticated weiter update (name), nicht update (is_admin).
--   g)  Neue Spalten (avatar_item, neu_intern) bleiben für anon gesperrt, auch nach erneutem Lauf.
--   h)  Selbstprüfung bricht ab und ändert nichts, wenn 1) eine gesperrte Spalte über PUBLIC lesbar ist,
--       2) anon ein Schreibrecht hat (Tabelle oder Spalte), 3) authenticated das Leserecht fehlt.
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
create policy "Profile lesen" on public.profiles for select to anon, authenticated using (is_public and not banned);
create policy "Eigenes Profil bearbeiten" on public.profiles for update to authenticated using (true) with check (true);

-- Ausgangslage wie nach 20261117140000_profiles_grants_zurueck.sql
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public,
              avatar_path, banner_path) on public.profiles to authenticated;

-- Stellvertreter für storage.objects mit den beiden Lese-Policies
create table public.objects (bucket_id text, name text, primary key (bucket_id, name));
alter table public.objects enable row level security;
grant select on public.objects to anon, authenticated;
create policy "Xyntal Profilbilder lesen" on public.objects for select to anon, authenticated
  using (bucket_id = 'avatars' and exists (select 1 from public.profiles p where p.avatar_path = objects.name));
create policy "Xyntal Banner lesen" on public.objects for select to anon, authenticated
  using (bucket_id = 'banners' and exists (select 1 from public.profiles p where p.banner_path = objects.name));

insert into public.profiles (id, name, headline, about, avatar_path, banner_path, status, is_admin, banned, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'Ada', 'Baut', 'Über Ada', 'a/1.jpg', 'a/b.jpg', 'approved', true, false, now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000000002', 'Ben', 'Lernt', 'Über Ben', 'b/2.jpg', null, 'approved', false, false, now() - interval '1 day'),
  ('00000000-0000-0000-0000-000000000003', 'Cem', '', '', null, null, 'rejected', false, false, now()),
  ('00000000-0000-0000-0000-000000000004', 'Dia', '', '', 'd/4.jpg', 'd/b.jpg', 'approved', false, true, now());
insert into public.objects values ('avatars', 'a/1.jpg'), ('avatars', 'd/4.jpg'), ('avatars', 'niemand.jpg'),
  ('banners', 'a/b.jpg'), ('banners', 'a/1.jpg');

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

-- Für anon lesbare Spalten, sortiert
create function pg_temp.anon_reads() returns text language sql as $$
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('anon', a.attrelid, a.attnum, 'select');
$$;

-- V) Vorher
set role anon;
do $$ begin
  assert (select count(*) from (select * from public.profiles) t) = 3, 'V: anon liest vorher select *';
  assert (select count(*) from public.profiles where is_admin) = 1, 'V: anon liest vorher is_admin';
  assert (select about from public.profiles where name = 'Ada') = 'Über Ada', 'V: anon liest vorher about';
end $$;
reset role;

\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
-- zweimal ausführbar
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql

-- a) + b)
select pg_temp.denied('anon', 'select * from public.profiles');
select pg_temp.denied('anon', format('select %I from public.profiles', c)),
       pg_temp.denied('anon', format('select id from public.profiles where %I is not null', c)),
       pg_temp.denied('anon', format('select id from public.profiles order by %I', c))
  from unnest(array['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked',
                    'about', 'phase', 'category', 'offer', 'seek', 'linkedin', 'instagram', 'website',
                    'is_public', 'is_verified']) c;
do $$ begin
  assert pg_temp.anon_reads() = 'avatar_path, banner_path, created_at, headline, id, name, status',
    'b: anon liest genau die sieben Spalten, ist: ' || pg_temp.anon_reads();
end $$;

-- c) + d)
set role anon;
do $$
declare n int; names text[];
begin
  select count(*) into n from (
    select id, name, headline, avatar_path, banner_path, status, created_at from public.profiles) t;
  assert n = 3, 'c: anon liest die 7 freigegebenen Spalten; das gesperrte Profil fehlt (Zeilenregel wirkt)';
  select array_agg(name) into names from (
    select id, name, avatar_path from public.profiles where status <> 'rejected' order by created_at desc) t;
  assert names = array['Ben', 'Ada'], 'c: Abfrage der Mitgliederseite (Filter status, Sortierung created_at)';
  select array_agg(name order by name) into names from (
    select id, name, headline, avatar_path from public.profiles where id = '00000000-0000-0000-0000-000000000001') t;
  assert names = array['Ada'], 'c: Einbettung der Community (id, name, headline, avatar_path)';
  assert (select array_agg(name order by name) from public.objects where bucket_id = 'avatars') = array['a/1.jpg'],
    'd: Profilbild-Policy liest avatar_path; fremder Pfad und Bild des gesperrten Profils bleiben verborgen';
  assert (select array_agg(name order by name) from public.objects where bucket_id = 'banners') = array['a/b.jpg'],
    'd: Banner-Policy liest banner_path; ein Profilbild-Pfad im Banner-Bucket bleibt verborgen';
end $$;
reset role;

-- e)
set role authenticated;
do $$ begin
  assert (select count(*) from (select * from public.profiles) t) = 3, 'e: authenticated liest select *';
  assert (select count(*) from public.profiles
           where is_admin and not is_premium and plan is null and not is_beta_tester
             and not banned and banned_until is null and not review_locked
             and about = 'Über Ada' and is_public and not is_verified) = 1, 'e: authenticated liest alle Spalten';
end $$;
reset role;

-- f)
do $$ begin
  assert not has_table_privilege('anon', 'public.profiles', 'insert, update, delete, truncate, references, trigger'), 'f: anon schreibt nicht';
  assert not has_any_column_privilege('anon', 'public.profiles', 'insert, update, references'), 'f: anon schreibt keine Spalte';
  assert has_column_privilege('authenticated', 'public.profiles', 'name', 'update'), 'f: authenticated ändert name';
  assert not has_column_privilege('authenticated', 'public.profiles', 'is_admin', 'update'), 'f: authenticated ändert is_admin nicht';
  assert has_table_privilege('authenticated', 'public.profiles', 'select'), 'f: authenticated liest die Tabelle';
end $$;
select pg_temp.denied('anon', 'update public.profiles set name = ''x''');
select pg_temp.denied('anon', 'delete from public.profiles');
select pg_temp.denied('anon', 'insert into public.profiles (id) values (gen_random_uuid())');

-- g)
alter table public.profiles add column avatar_item text, add column neu_intern text;
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
select pg_temp.denied('anon', 'select avatar_item from public.profiles');
select pg_temp.denied('anon', 'select neu_intern from public.profiles');

-- h) Die Migration ist eine eigene Transaktion (begin/commit); der Abbruch wird deshalb über das Ergebnis geprüft.
--    Vor jedem Lauf bekommt anon direkt das Leserecht auf plan. Ein durchgelaufener revoke hätte es entfernt:
--    Steht es danach noch da, ist die ganze Migration zurückgerollt. Die erwarteten Fehler erscheinen in der Ausgabe.
\set ON_ERROR_STOP off

-- h1) gesperrte Spalte über PUBLIC lesbar
grant select (is_admin) on public.profiles to public;
grant select (plan) on public.profiles to anon;
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\set ON_ERROR_STOP on
do $$ begin assert has_column_privilege('anon', 'public.profiles', 'plan', 'select'), 'h1: Abbruch bei Leserecht über PUBLIC'; end $$;
revoke select (is_admin) on public.profiles from public;
\set ON_ERROR_STOP off

-- h2a) anon mit Schreibrecht auf eine Spalte
grant update (name) on public.profiles to anon;
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\set ON_ERROR_STOP on
do $$ begin assert has_column_privilege('anon', 'public.profiles', 'plan', 'select'), 'h2a: Abbruch bei update (name) für anon'; end $$;
revoke update (name) on public.profiles from anon;
\set ON_ERROR_STOP off

-- h2b) anon mit Schreibrecht auf die Tabelle
grant delete on public.profiles to anon;
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\set ON_ERROR_STOP on
do $$ begin assert has_column_privilege('anon', 'public.profiles', 'plan', 'select'), 'h2b: Abbruch bei delete für anon'; end $$;
revoke delete on public.profiles from anon;
\set ON_ERROR_STOP off

-- h3) authenticated ohne Leserecht
revoke select on public.profiles from authenticated;
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\set ON_ERROR_STOP on
do $$ begin assert has_column_privilege('anon', 'public.profiles', 'plan', 'select'), 'h3: Abbruch ohne Leserecht für authenticated'; end $$;
grant select on public.profiles to authenticated;

-- Gegenprobe zu h: Ohne Störung läuft die Migration durch und nimmt das Recht auf plan zurück.
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
select pg_temp.denied('anon', 'select plan from public.profiles');
do $$ begin
  assert pg_temp.anon_reads() = 'avatar_path, banner_path, created_at, headline, id, name, status',
    'Endstand: anon liest genau die sieben Spalten, ist: ' || pg_temp.anon_reads();
end $$;

select 'profiles_spalten_anon: alle Prüfungen bestanden' as ergebnis;
