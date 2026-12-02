-- authenticated liest von profiles nur die Inhaltsspalten (17 feste, dazu avatar_item, falls vorhanden); interne Felder der eigenen Zeile kommen aus get_my_profile(),
-- die fremder Zeilen für Admins aus admin_member_flags() (Migration 20261203120000_profiles_spalten_authenticated.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/profiles_spalten_authenticated.sql
-- Ohne laufendes Postgres: eigenen Wegwerf-Cluster starten (initdb --locale=C, LC_ALL=C; bei langem Pfad
--   TCP-Port statt Unix-Socket: -c listen_addresses=127.0.0.1 -c unix_socket_directories='').
--
-- Nachgebaut, nicht Teil der Migration unter Test:
--   Rollen anon/authenticated; auth.uid() aus request.jwt.claim.sub (wie Supabase); mfa_ok() über den Schalter test.mfa.
--   profiles mit den 25 Spalten der laufenden Datenbank und den Rechten aus 20261117140000_profiles_grants_zurueck.sql
--   (Ausgangslage), "Profile lesen" (eigene Zeile, sonst nicht gesperrt und freigeschaltet, Admins alles),
--   "2FA erzwingen" (restriktiv) und "Eigenes Profil bearbeiten".
--   is_admin() (20261118250000), ban_active() (20261103180000), die Limit-Funktionen (20261107170000, 20261107190000).
--   storage.objects als einfache Tabelle (bucket_id, name, metadata) mit den drei Upload-Policies in der Fassung VOR
--   der Migration, wortgleich aus 20261107170000_avatar_video.sql, 20261107190000_banner_limits_table.sql und
--   20261108220000_page_media_admin.sql, dazu den beiden Lese-Policies für Profilbild und Banner.
--   public.messages mit einer Policy wie "Nachrichten senden" (liest id und status fremder Profile).
-- Teil 1 (20261202120000_profiles_spalten_anon.sql) und die Migration unter Test werden unverändert per \i eingespielt.
--
-- Geprüft wird, jede Zusage mit Gegenprobe:
--   V)  Vorher: authenticated liest select * und is_admin/banned/plan FREMDER Profile (die Lücke ist belegt).
--       Die Upload-Matrix (wer darf was in welchen Eimer) wird mit den alten Policies aufgenommen.
--   a)  authenticated: select * scheitert mit 42501; update … returning * ebenso.
--   b)  authenticated: jede der 7 internen Spalten scheitert mit 42501, auch als Filter, Sortierung und in der eigenen Zeile.
--   c)  authenticated: genau die 18 Inhaltsspalten sind lesbar; die Abfragen der Website laufen; die Zeilenregel wirkt
--       weiter, obwohl sie gesperrte Spalten nutzt (das gesperrte Profil fehlt, die eigene gesperrte Zeile bleibt lesbar).
--   d)  get_my_profile(): nur die eigene Zeile, mit internen Feldern; auch für ein gesperrtes Mitglied; nichts ohne
--       zweiten Faktor, ohne uid und für ein unbekanntes Konto; anon darf sie nicht ausführen (42501).
--   e)  admin_member_flags(): wirft für Mitglied, gesperrten Admin und Admin ohne zweiten Faktor; liefert Admins alle
--       Profile; anon darf sie nicht ausführen.
--   f)  Upload-Policies: Matrix nachher = Matrix vorher = erwartete Matrix (Premium/Nicht-Premium, Tarif-Größen,
--       Admin-Größen, gesperrt, abgelaufene Sperre, ohne zweiten Faktor, fremder Ordner). Kein Eintrag scheitert an
--       einem Spaltenrecht. Gegenprobe: Die alten Policies scheitern nach dem revoke JEDES Mal an einem Spaltenrecht.
--   g)  Andere Leser laufen weiter: Lese-Policies für Profilbild/Banner, "Nachrichten senden" (id, status).
--   h)  Schreibrechte: Update einer eigenen Inhaltsspalte geht (auch mit returning der Inhaltsspalten), fremde Zeile
--       bleibt unberührt, is_admin/is_premium/banned/plan/status lassen sich nicht setzen; kein insert/delete.
--   i)  anon bleibt beim Stand aus Teil 1 (sieben Spalten); Teil 1 läuft auch NACH Teil 2 noch einmal durch.
--   j)  Neue Spalte bleibt für authenticated gesperrt, get_my_profile() liefert sie der eigenen Zeile.
--   k)  Selbstprüfung bricht ab und ändert nichts, wenn 1) eine interne Spalte über PUBLIC lesbar ist, 2) Teil 1 fehlt
--       (anon liest die Tabelle), 3) authenticated eine interne Spalte ändern darf (auch über ein Update-Recht auf die
--       ganze Tabelle), 3c) authenticated is_verified (direkt oder über PUBLIC) oder status ändern darf, 5) authenticated löschen darf, 6) eine fremde Policy eine gesperrte Spalte liest, 7) anon die
--       Funktion ausführen darf (über PUBLIC), 8) eine Voraussetzung fehlt.
--       k4) Abweichendes Update-Recht vorher (13 statt 14 Spalten): Die Migration läuft durch und lässt es genau so.
--   L)  Live-Fall OHNE avatar_item: profiles neu aufgebaut wie die laufende Datenbank (24 Spalten in deren Reihenfolge,
--       select auf die ganze Tabelle, update auf 13 Spalten). Teil 1 und Teil 2 laufen je zweimal durch; danach liest
--       authenticated genau 17 Spalten, ändert weiter genau die 13, select * und interne Spalten scheitern, die
--       Upload-Matrix bleibt, Selbstprüfung greift bei Manipulation, abweichendes Update-Recht (12) bleibt unverändert.
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create schema storage;
grant usage on schema public, auth, storage to anon, authenticated;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
-- Schalter statt echter 2FA: test.mfa = 'aus' heißt, der Sitzung fehlt der zweite Faktor.
create function public.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(current_setting('test.mfa', true), '') <> 'aus';
$$;
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;
create function public.avatar_video_limit_bytes(p_plan text, p_admin boolean)
returns bigint language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_admin, false) then null
    when p_plan in ('Plus', 'Forge', 'Pulse') then 10 * 1024 * 1024::bigint
    when p_plan in ('Pro', 'Crew', 'Nexus') then 25 * 1024 * 1024::bigint
    else 0::bigint
  end;
$$;
create function public.avatar_animated_limit_bytes(p_plan text, p_admin boolean)
returns bigint language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_admin, false) then null
    when p_plan in ('Pro', 'Crew', 'Nexus') then 8 * 1024 * 1024::bigint
    else 4 * 1024 * 1024::bigint
  end;
$$;
create function public.banner_video_limit_bytes(p_plan text, p_admin boolean)
returns bigint language sql immutable set search_path = '' as $$
  select public.avatar_video_limit_bytes(p_plan, p_admin);
$$;

create table public.profiles (
  id uuid primary key, name text not null default '', headline text not null default '', about text not null default '',
  phase text, category text, offer text, seek text, linkedin text, instagram text, website text,
  avatar_path text, banner_path text, avatar_item text not null default '', is_public boolean not null default true,
  status text not null default 'pending', created_at timestamptz not null default now(),
  is_verified boolean not null default false,
  is_admin boolean not null default false, is_premium boolean not null default false, plan text not null default 'Free',
  is_beta_tester boolean not null default false, banned boolean not null default false, banned_until timestamptz,
  review_locked boolean not null default false);
do $$ begin
  assert (select count(*) from pg_attribute where attrelid = 'public.profiles'::regclass and attnum > 0) = 25, 'Nachbau hat 25 Spalten';
end $$;

create function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin and not public.ban_active(banned, banned_until) from public.profiles where id = auth.uid()), false) and public.mfa_ok();
$$;

alter table public.profiles enable row level security;
create policy "Profile lesen" on public.profiles for select to anon, authenticated
  using (id = (select auth.uid())
         or (not public.ban_active(banned, banned_until) and status = 'approved')
         or (select public.is_admin()));
create policy "2FA erzwingen" on public.profiles as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "Eigenes Profil bearbeiten" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Ausgangslage wie nach 20261117140000_profiles_grants_zurueck.sql (mit avatar_item)
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public,
              avatar_path, banner_path, avatar_item) on public.profiles to authenticated;

-- Stellvertreter für storage.objects
create table storage.objects (bucket_id text not null, name text not null, metadata jsonb, primary key (bucket_id, name));
alter table storage.objects enable row level security;
grant select, insert on storage.objects to anon, authenticated;
create policy "Xyntal Profilbilder lesen" on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatars' and exists (select 1 from public.profiles p where p.avatar_path = objects.name));
create policy "Xyntal Banner lesen" on storage.objects for select to anon, authenticated
  using (bucket_id = 'banners' and exists (select 1 from public.profiles p where p.banner_path = objects.name));

-- Die drei Upload-Policies VOR der Migration (wortgleich aus den drei genannten Dateien)
create policy "Xyntal eigenes Profilbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|gif|webp|mp4|webm)$')
  and exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid())
       and (storage.objects.name ~ '\.jpg$' or p.is_premium)
       and (storage.objects.name ~ '\.jpg$'
            or p.is_admin
            or (storage.objects.name ~ '\.(mp4|webm)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.avatar_video_limit_bytes(p.plan, p.is_admin), 9223372036854775807))
            or (storage.objects.name ~ '\.(gif|webp)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.avatar_animated_limit_bytes(p.plan, p.is_admin), 9223372036854775807)))
  )
);
create policy "Xyntal eigenes Banner hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'banners'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$')
  and exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.is_premium
       and (storage.objects.name ~ '\.(jpg|png)$'
            or p.is_admin
            or (storage.objects.name ~ '\.(mp4|webm)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.banner_video_limit_bytes(p.plan, p.is_admin), 9223372036854775807))
            or (storage.objects.name ~ '\.(gif|webp)$'
                and coalesce((storage.objects.metadata->>'size')::bigint, 0)
                    <= coalesce(public.avatar_animated_limit_bytes(p.plan, p.is_admin), 9223372036854775807)))
  )
);
create policy "Xyntal Seitenbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'page-media'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$')
  and exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and not public.ban_active(p.banned, p.banned_until)
       and (coalesce(p.is_admin, false)
            or coalesce((storage.objects.metadata->>'size')::bigint, 0)
               <= case when storage.objects.name ~ '\.(mp4|webm)$' then 15728640 else 3145728 end)
  )
);
-- Die alten Fassungen aufheben: Gegenprobe in f) spielt sie nach der Migration noch einmal ein.
create table pg_temp.alte_policies as
  select policyname, format('create policy %I on storage.objects for insert to authenticated with check (%s)', policyname, with_check) as ddl
    from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT';

-- Stellvertreter für "Nachrichten senden": liest id und status eines fremden Profils mit den Rechten des Aufrufers
create table public.messages (sender_id uuid not null, recipient_id uuid not null, body text not null);
alter table public.messages enable row level security;
grant insert on public.messages to authenticated;
create policy "Nachrichten senden" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid())
              and exists (select 1 from public.profiles p where p.id = recipient_id and p.status <> 'rejected'));

-- Ada: Admin. Ben: Mitglied ohne Tarif. Cem: Plus. Dia: gesperrt (Plus). Eli: Sperre abgelaufen. Fay: Pro. Gus: gesperrter Admin.
insert into public.profiles (id, name, about, avatar_path, banner_path, status, is_admin, is_premium, plan, is_beta_tester, banned, banned_until, review_locked) values
  ('00000000-0000-0000-0000-000000000001', 'Ada', 'Über Ada', '00000000-0000-0000-0000-000000000001/a.jpg', '00000000-0000-0000-0000-000000000001/b.jpg', 'approved', true,  true,  'Free', true,  false, null, false),
  ('00000000-0000-0000-0000-000000000002', 'Ben', 'Über Ben', '00000000-0000-0000-0000-000000000002/a.jpg', null, 'approved', false, false, 'Free', false, false, null, true),
  ('00000000-0000-0000-0000-000000000003', 'Cem', '', null, null, 'approved', false, true,  'Plus', false, false, null, false),
  ('00000000-0000-0000-0000-000000000004', 'Dia', '', '00000000-0000-0000-0000-000000000004/a.jpg', null, 'approved', false, true,  'Plus', false, true,  null, false),
  ('00000000-0000-0000-0000-000000000005', 'Eli', '', null, null, 'approved', false, false, 'Free', false, true,  now() - interval '1 day', false),
  ('00000000-0000-0000-0000-000000000006', 'Fay', '', null, null, 'approved', false, true,  'Pro',  false, false, null, false),
  ('00000000-0000-0000-0000-000000000007', 'Gus', '', null, null, 'approved', true,  true,  'Free', false, true,  now() + interval '1 day', false);
insert into storage.objects (bucket_id, name) values
  ('avatars', '00000000-0000-0000-0000-000000000001/a.jpg'), ('avatars', '00000000-0000-0000-0000-000000000004/a.jpg'),
  ('avatars', 'niemand.jpg'), ('banners', '00000000-0000-0000-0000-000000000001/b.jpg');

-- Anmelden als Konto n (1 = Ada …; 0 = authenticated ohne uid); mfa = false: Sitzung ohne zweiten Faktor.
create function pg_temp.login(n int, mfa boolean default true) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', case when n > 0 then '00000000-0000-0000-0000-' || lpad(n::text, 12, '0') else '' end, false);
  perform set_config('test.mfa', case when mfa then 'an' else 'aus' end, false);
  set role authenticated;
end $$;
create function pg_temp.logout() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('test.mfa', 'an', false);
end $$;

-- Erwartet 42501 mit "permission denied" (Tabellen-, Spalten- oder Funktionsrecht) für die Abfrage q als Konto n.
-- Eine verletzte Zeilenregel hat denselben Code, aber einen anderen Text und zählt hier NICHT.
create function pg_temp.denied(n int, q text) returns void language plpgsql as $$
declare msg text;
begin
  perform pg_temp.login(n);
  begin
    execute q;
  exception when insufficient_privilege then
    msg := sqlerrm;
    perform pg_temp.logout();
    if msg !~ '^permission denied' then raise exception 'erwartet "permission denied", kam: % [%] %', msg, n, q; end if;
    return;
  end;
  perform pg_temp.logout();
  raise exception 'erwartet 42501, lief aber durch: [%] %', n, q;
end $$;
-- Dasselbe als anon
create function pg_temp.denied_anon(q text) returns void language plpgsql as $$
begin
  set role anon;
  begin
    execute q;
  exception when insufficient_privilege then
    reset role;
    if sqlerrm !~ '^permission denied' then raise exception 'erwartet "permission denied", kam: % [anon] %', sqlerrm, q; end if;
    return;
  end;
  reset role;
  raise exception 'erwartet 42501, lief aber durch: [anon] %', q;
end $$;

-- Für die Rolle r lesbare bzw. änderbare Spalten, sortiert
create function pg_temp.cols(r text, priv text) returns text language sql as $$
  select coalesce(string_agg(a.attname, ', ' order by a.attname), '') from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege(r, a.attrelid, a.attnum, priv);
$$;

-- Ein Upload-Versuch als Konto n in den eigenen Ordner (oder in den von Konto "ordner").
--   'ja'     die Policies erlauben ihn
--   'nein'   eine Zeilenregel lehnt ab (new row violates row-level security policy)
--   'RECHT'  ein Tabellen-/Spaltenrecht fehlt (permission denied) -- das darf nach der Migration nie vorkommen
create function pg_temp.upload(n int, bucket text, ext text, size bigint, mfa boolean default true, ordner int default null)
returns text language plpgsql as $$
declare res text;
begin
  perform pg_temp.login(n, mfa);
  begin
    insert into storage.objects (bucket_id, name, metadata)
    values (bucket, '00000000-0000-0000-0000-' || lpad(coalesce(ordner, n)::text, 12, '0') || '/' || gen_random_uuid() || '.' || ext,
            jsonb_build_object('size', size));
    res := 'ja';
  exception when insufficient_privilege then
    res := case when sqlerrm ~ '^permission denied' then 'RECHT' else 'nein' end;
  end;
  perform pg_temp.logout();
  return res;
end $$;

-- Die Matrix: jede Zeile ein Fall, das Ergebnis als Text "Fall=ja/nein". MB = 1048576.
create function pg_temp.matrix() returns text language sql as $$
  select string_agg(fall || '=' || pg_temp.upload(n, bucket, ext, size, mfa, ordner), E'\n' order by nr)
    from (values
      -- Profilbild: JPG jeder (auch gesperrt -- die Sperre setzt "Sperre: nichts hochladen" getrennt durch), sonst nur Premium mit Tarifgrenze
      ( 1, 'avatar jpg Ben',            2, 'avatars', 'jpg',  1048576::bigint, true,  null::int),
      ( 2, 'avatar gif Ben (ohne Tarif)', 2, 'avatars', 'gif',  1048576, true,  null),
      ( 3, 'avatar gif Cem 4MB',        3, 'avatars', 'gif',  4194304, true,  null),
      ( 4, 'avatar gif Cem 4MB+1',      3, 'avatars', 'gif',  4194305, true,  null),
      ( 5, 'avatar gif Fay 8MB',        6, 'avatars', 'gif',  8388608, true,  null),
      ( 6, 'avatar mp4 Cem 10MB',       3, 'avatars', 'mp4', 10485760, true,  null),
      ( 7, 'avatar mp4 Cem 10MB+1',     3, 'avatars', 'mp4', 10485761, true,  null),
      ( 8, 'avatar mp4 Fay 25MB',       6, 'avatars', 'mp4', 26214400, true,  null),
      ( 9, 'avatar mp4 Ada 400MB (Admin)', 1, 'avatars', 'mp4', 419430400, true, null),
      (10, 'avatar png Cem (Endung)',   3, 'avatars', 'png',  1000, true,  null),
      (11, 'avatar jpg Ben fremder Ordner', 2, 'avatars', 'jpg', 1000, true, 3),
      (12, 'avatar jpg Ben ohne 2FA',   2, 'avatars', 'jpg',  1000, false, null),
      (13, 'avatar jpg Dia (gesperrt)', 4, 'avatars', 'jpg',  1000, true,  null),
      -- Banner: nur Premium
      (20, 'banner jpg Ben (ohne Tarif)', 2, 'banners', 'jpg',  1000, true,  null),
      (21, 'banner png Cem',            3, 'banners', 'png',  1000, true,  null),
      (22, 'banner mp4 Cem 10MB',       3, 'banners', 'mp4', 10485760, true,  null),
      (23, 'banner mp4 Cem 10MB+1',     3, 'banners', 'mp4', 10485761, true,  null),
      (24, 'banner webp Cem 4MB+1',     3, 'banners', 'webp', 4194305, true,  null),
      (25, 'banner mp4 Ada 400MB (Admin)', 1, 'banners', 'mp4', 419430400, true, null),
      (26, 'banner png Cem ohne 2FA',   3, 'banners', 'png',  1000, false, null),
      (27, 'banner png Cem fremder Ordner', 3, 'banners', 'png', 1000, true, 6),
      -- Seitenbild: jeder nicht Gesperrte, 3 MB Bild / 15 MB Video, Admin ohne Grenze
      (30, 'seite png Ben 3MB',         2, 'page-media', 'png',  3145728, true,  null),
      (31, 'seite png Ben 3MB+1',       2, 'page-media', 'png',  3145729, true,  null),
      (32, 'seite mp4 Ben 15MB',        2, 'page-media', 'mp4', 15728640, true,  null),
      (33, 'seite mp4 Ben 15MB+1',      2, 'page-media', 'mp4', 15728641, true,  null),
      (34, 'seite mp4 Ada 400MB (Admin)', 1, 'page-media', 'mp4', 419430400, true, null),
      (35, 'seite png Dia (gesperrt)',  4, 'page-media', 'png',  1000, true,  null),
      (36, 'seite png Eli (Sperre abgelaufen)', 5, 'page-media', 'png', 1000, true, null),
      (37, 'seite png Gus (gesperrter Admin)', 7, 'page-media', 'png', 1000, true, null),
      (38, 'seite png Ben ohne 2FA',    2, 'page-media', 'png',  1000, false, null),
      (39, 'seite png ohne uid',        0, 'page-media', 'png',  1000, true,  2),
      (40, 'seite png Ben fremder Ordner', 2, 'page-media', 'png', 1000, true, 3),
      (41, 'fremder Eimer Ada',         1, 'geheim', 'png',  1000, true,  null)
    ) as t (nr, fall, n, bucket, ext, size, mfa, ordner);
$$;
create table pg_temp.matrizen (wann text primary key, m text not null);

-- V) Vorher
select pg_temp.login(2);
do $$ begin
  assert (select count(*) from (select * from public.profiles) t) = 5, 'V: authenticated liest vorher select * (alle außer den gesperrten Dia und Gus)';
  assert (select array_agg(name order by name) from public.profiles where is_admin) = array['Ada'], 'V: Ben liest vorher, wer Admin ist';
  assert (select plan from public.profiles where name = 'Cem') = 'Plus', 'V: Ben liest vorher den Tarif von Cem';
  assert (select banned_until is not null from public.profiles where name = 'Eli'), 'V: Ben liest vorher die Sperrhistorie von Eli';
end $$;
select pg_temp.logout();
insert into pg_temp.matrizen values ('vorher', pg_temp.matrix());
delete from storage.objects where metadata is not null;

\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
-- zweimal ausführbar
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql

-- a) + b)
select pg_temp.denied(2, 'select * from public.profiles');
select pg_temp.denied(2, 'select count(*) from (select p from public.profiles p) t');
select pg_temp.denied(2, 'update public.profiles set name = ''Ben'' where id = auth.uid() returning *');
select pg_temp.denied(1, 'select * from public.profiles');
select pg_temp.denied(2, format('select %I from public.profiles', c)),
       pg_temp.denied(2, format('select %I from public.profiles where id = auth.uid()', c)),
       pg_temp.denied(2, format('select id from public.profiles where %I is not null', c)),
       pg_temp.denied(2, format('select id from public.profiles order by %I', c)),
       pg_temp.denied(2, format('update public.profiles set name = name where id = auth.uid() returning %I', c)),
       pg_temp.denied(1, format('select %I from public.profiles', c))
  from unnest(array['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked']) c;

-- c)
do $$ begin
  assert pg_temp.cols('authenticated', 'select') = 'about, avatar_item, avatar_path, banner_path, category, created_at, headline, id, '
    || 'instagram, is_public, is_verified, linkedin, name, offer, phase, seek, status, website',
    'c: authenticated liest genau die 18 Spalten, ist: ' || pg_temp.cols('authenticated', 'select');
  assert not has_table_privilege('authenticated', 'public.profiles', 'select'), 'c: kein Leserecht auf die ganze Tabelle';
end $$;
select pg_temp.login(2);
do $$
declare n int; names text[];
begin
  select count(*) into n from (
    select id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, avatar_path, banner_path,
           avatar_item, is_public, status, created_at, is_verified from public.profiles) t;
  assert n = 5, 'c: die 18 Spalten sind lesbar; die gesperrten Dia und Gus fehlen (Zeilenregel wirkt trotz gesperrter Spalten)';
  select array_agg(name order by name) into names from (
    select id, name, avatar_path from public.profiles where status <> 'rejected' order by created_at desc) t;
  assert names = array['Ada', 'Ben', 'Cem', 'Eli', 'Fay'], 'c: Abfrage der Mitgliederseite';
  assert (select count(*) from public.profiles where id = auth.uid() and status = 'approved') = 1, 'c: notifications.js (id, status)';
end $$;
select pg_temp.login(4);
do $$ begin
  assert (select array_agg(name) from (select id, name, status from public.profiles where id = auth.uid()) t) = array['Dia'],
    'c: das gesperrte Mitglied liest die Inhaltsspalten der eigenen Zeile weiter';
end $$;
select pg_temp.logout();

-- d) get_my_profile()
select pg_temp.login(2);
do $$
declare r public.profiles;
begin
  assert (select count(*) from public.get_my_profile()) = 1, 'd: genau eine Zeile';
  select * into r from public.get_my_profile();
  assert r.id = auth.uid() and r.name = 'Ben', 'd: es ist die eigene Zeile';
  assert r.is_admin = false and r.is_premium = false and r.plan = 'Free' and r.is_beta_tester = false
     and r.banned = false and r.banned_until is null and r.review_locked = true and r.about = 'Über Ben',
    'd: interne Felder und Inhaltsfelder der eigenen Zeile kommen mit';
end $$;
select pg_temp.login(1);
do $$ begin
  assert (select array_agg(name) from public.get_my_profile()) = array['Ada'], 'd: auch ein Admin bekommt nur die eigene Zeile';
  assert (select is_admin and is_premium and is_beta_tester from public.get_my_profile()), 'd: Admin-Kennzeichen der eigenen Zeile';
end $$;
select pg_temp.login(4);
do $$ begin
  assert (select banned and banned_until is null and plan = 'Plus' from public.get_my_profile()),
    'd: das gesperrte Mitglied liest die eigene Zeile samt Sperre';
end $$;
select pg_temp.login(7);
do $$ begin
  assert (select banned and banned_until > now() and is_admin from public.get_my_profile()), 'd: gesperrter Admin liest die eigene Zeile';
end $$;
select pg_temp.login(2, false);
do $$ begin
  assert (select count(*) from public.get_my_profile()) = 0, 'd: ohne zweiten Faktor keine Zeile (wie "2FA erzwingen")';
  assert (select count(*) from (select id from public.profiles) t) = 0, 'd: Gegenprobe -- die Tabelle zeigt dann auch nichts';
end $$;
select pg_temp.login(0);
do $$ begin
  assert (select count(*) from public.get_my_profile()) = 0, 'd: ohne uid keine Zeile';
end $$;
select pg_temp.login(99);
do $$ begin
  assert (select count(*) from public.get_my_profile()) = 0, 'd: unbekanntes Konto bekommt keine Zeile';
end $$;
select pg_temp.logout();
select pg_temp.denied_anon('select * from public.get_my_profile()');
do $$ begin
  -- anon mit einer (gefälschten) uid in der Sitzung: das Ausführungsrecht fehlt trotzdem
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
  perform pg_temp.denied_anon('select is_admin from public.get_my_profile()');
  perform set_config('request.jwt.claim.sub', '', false);
end $$;

-- e) admin_member_flags()
create function pg_temp.flags_error(n int, mfa boolean default true) returns text language plpgsql as $$
declare msg text := 'kein Fehler';
begin
  perform pg_temp.login(n, mfa);
  begin
    perform * from public.admin_member_flags();
  exception when others then msg := sqlerrm;
  end;
  perform pg_temp.logout();
  return msg;
end $$;
do $$ begin
  assert pg_temp.flags_error(2) = 'Nur für Admins.', 'e: Mitglied: ' || pg_temp.flags_error(2);
  assert pg_temp.flags_error(7) = 'Nur für Admins.', 'e: gesperrter Admin: ' || pg_temp.flags_error(7);
  assert pg_temp.flags_error(1, false) = 'Nur für Admins.', 'e: Admin ohne zweiten Faktor: ' || pg_temp.flags_error(1, false);
  assert pg_temp.flags_error(0) = 'Nur für Admins.', 'e: ohne uid: ' || pg_temp.flags_error(0);
  assert pg_temp.flags_error(1) = 'kein Fehler', 'e: Admin: ' || pg_temp.flags_error(1);
end $$;
select pg_temp.login(1);
do $$
declare cols text;
begin
  assert (select count(*) from public.admin_member_flags()) = 7, 'e: Admin bekommt alle Profile, auch gesperrte';
  assert (select banned and banned_until is null from public.admin_member_flags() where id = '00000000-0000-0000-0000-000000000004'), 'e: Sperre von Dia';
  assert (select banned and banned_until < now() from public.admin_member_flags() where id = '00000000-0000-0000-0000-000000000005'), 'e: abgelaufene Sperre von Eli';
  assert (select is_beta_tester and not is_verified from public.admin_member_flags() where id = '00000000-0000-0000-0000-000000000001'), 'e: Beta/Verifiziert von Ada';
  select string_agg(key, ', ' order by key) into cols from jsonb_object_keys((select to_jsonb(f) from public.admin_member_flags() f limit 1)) key;
  assert cols = 'banned, banned_until, id, is_beta_tester, is_verified', 'e: genau fünf Felder, ist: ' || cols;
end $$;
select pg_temp.logout();
select pg_temp.denied_anon('select * from public.admin_member_flags()');

-- f) Upload-Policies
insert into pg_temp.matrizen values ('nachher', pg_temp.matrix());
do $$
declare
  vorher text := (select m from pg_temp.matrizen where wann = 'vorher');
  nachher text := (select m from pg_temp.matrizen where wann = 'nachher');
  soll constant text := concat_ws(E'\n',
    'avatar jpg Ben=ja', 'avatar gif Ben (ohne Tarif)=nein', 'avatar gif Cem 4MB=ja', 'avatar gif Cem 4MB+1=nein',
    'avatar gif Fay 8MB=ja', 'avatar mp4 Cem 10MB=ja', 'avatar mp4 Cem 10MB+1=nein', 'avatar mp4 Fay 25MB=ja',
    'avatar mp4 Ada 400MB (Admin)=ja', 'avatar png Cem (Endung)=nein', 'avatar jpg Ben fremder Ordner=nein',
    'avatar jpg Ben ohne 2FA=nein', 'avatar jpg Dia (gesperrt)=ja',
    'banner jpg Ben (ohne Tarif)=nein', 'banner png Cem=ja', 'banner mp4 Cem 10MB=ja', 'banner mp4 Cem 10MB+1=nein',
    'banner webp Cem 4MB+1=nein', 'banner mp4 Ada 400MB (Admin)=ja', 'banner png Cem ohne 2FA=nein',
    'banner png Cem fremder Ordner=nein',
    'seite png Ben 3MB=ja', 'seite png Ben 3MB+1=nein', 'seite mp4 Ben 15MB=ja', 'seite mp4 Ben 15MB+1=nein',
    'seite mp4 Ada 400MB (Admin)=ja', 'seite png Dia (gesperrt)=nein', 'seite png Eli (Sperre abgelaufen)=ja',
    'seite png Gus (gesperrter Admin)=nein', 'seite png Ben ohne 2FA=nein', 'seite png ohne uid=nein',
    'seite png Ben fremder Ordner=nein', 'fremder Eimer Ada=nein');
begin
  assert vorher = soll, E'f: Matrix vorher weicht vom Soll ab:\n' || vorher;
  assert nachher = vorher, E'f: Matrix nachher weicht von vorher ab:\n' || nachher;
  assert nachher !~ 'RECHT', 'f: kein Upload scheitert an einem Spaltenrecht';
  assert (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT'
             and with_check ~ '\mget_my_profile\M' and with_check !~ '\mprofiles\M') = 3, 'f: alle drei Policies fragen get_my_profile()';
  assert (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT') = 3,
    'f: es bleiben genau drei Upload-Policies (keine doppelt)';
end $$;
-- Gegenprobe: Mit den alten Policies scheitert nach dem revoke jeder Upload an einem Spaltenrecht -- die Umstellung ist nötig.
begin;
drop policy "Xyntal eigenes Profilbild hochladen" on storage.objects;
drop policy "Xyntal eigenes Banner hochladen" on storage.objects;
drop policy "Xyntal Seitenbild hochladen" on storage.objects;
do $$ declare p record; begin for p in select ddl from pg_temp.alte_policies loop execute p.ddl; end loop; end $$;
do $$ begin
  assert pg_temp.upload(2, 'avatars', 'jpg', 1000) = 'RECHT', 'f: Gegenprobe Profilbild';
  assert pg_temp.upload(3, 'banners', 'png', 1000) = 'RECHT', 'f: Gegenprobe Banner';
  assert pg_temp.upload(2, 'page-media', 'png', 1000) = 'RECHT', 'f: Gegenprobe Seitenbild';
end $$;
rollback;
select pg_temp.logout();
delete from storage.objects where metadata is not null;

-- g) Andere Leser
select pg_temp.login(2);
do $$ begin
  assert (select array_agg(name order by name) from storage.objects where bucket_id = 'avatars')
         = array['00000000-0000-0000-0000-000000000001/a.jpg'],
    'g: Profilbild-Policy liest avatar_path; fremder Pfad und Bild der gesperrten Dia bleiben verborgen';
  assert (select count(*) from storage.objects where bucket_id = 'banners') = 1, 'g: Banner-Policy liest banner_path';
  insert into public.messages values (auth.uid(), '00000000-0000-0000-0000-000000000003', 'Hallo');
end $$;
select pg_temp.logout();
do $$ begin assert (select count(*) from public.messages) = 1, 'g: "Nachrichten senden" (id, status) läuft weiter'; end $$;

-- h) Schreibrechte
select pg_temp.login(2);
do $$
declare r record; n int;
begin
  update public.profiles set headline = 'Neu' where id = auth.uid()
    returning id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public, status into r;
  assert r.headline = 'Neu' and r.status = 'approved', 'h: eigene Inhaltsspalte ändern, Rückgabe wie in profil.js';
  update public.profiles set avatar_path = null where id = auth.uid() returning avatar_path into r;
  update public.profiles set avatar_item = 'stern' where id = auth.uid() returning avatar_item into r;
  assert r.avatar_item = 'stern', 'h: avatar_item ändern, Rückgabe wie in avatars.js';
  update public.profiles set headline = 'Gekapert' where id = '00000000-0000-0000-0000-000000000003';
  get diagnostics n = row_count;
  assert n = 0, 'h: fremde Zeile bleibt unberührt';
end $$;
select pg_temp.logout();
select pg_temp.denied(2, format('update public.profiles set %s where id = auth.uid()', s))
  from unnest(array['is_admin = true', 'is_premium = true', 'plan = ''Ultra''', 'is_beta_tester = true', 'banned = false',
                    'banned_until = null', 'review_locked = false', 'status = ''approved''', 'is_verified = true']) s;
select pg_temp.denied(4, 'update public.profiles set banned = false where id = auth.uid()');
select pg_temp.denied(2, 'delete from public.profiles where id = auth.uid()');
select pg_temp.denied(2, 'insert into public.profiles (id) values (gen_random_uuid())');
do $$ begin
  assert (select headline from public.profiles where name = 'Ben') = 'Neu' and (select headline from public.profiles where name = 'Cem') = '',
    'h: Ergebnis in der Tabelle';
  assert (select not is_admin and not is_premium and plan = 'Free' from public.profiles where name = 'Ben'), 'h: interne Felder unverändert';
  assert (select banned from public.profiles where name = 'Dia'), 'h: Dia bleibt gesperrt';
  assert pg_temp.cols('authenticated', 'update') = 'about, avatar_item, avatar_path, banner_path, category, headline, instagram, '
    || 'is_public, linkedin, name, offer, phase, seek, website', 'h: Update-Recht unverändert (14 Spalten), ist: ' || pg_temp.cols('authenticated', 'update');
end $$;

-- i) anon: Stand aus Teil 1; Teil 1 läuft nach Teil 2 noch einmal durch und ändert an authenticated nichts
do $$ begin
  assert pg_temp.cols('anon', 'select') = 'avatar_path, banner_path, created_at, headline, id, name, status', 'i: anon liest die sieben Spalten';
end $$;
select pg_temp.denied_anon('select * from public.profiles');
select pg_temp.denied_anon('select is_admin from public.profiles');
select pg_temp.denied_anon('select about from public.profiles');
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
do $$ begin
  assert pg_temp.cols('anon', 'select') = 'avatar_path, banner_path, created_at, headline, id, name, status', 'i: anon nach erneutem Teil 1';
  assert pg_temp.cols('authenticated', 'select') = 'about, avatar_item, avatar_path, banner_path, category, created_at, headline, id, '
    || 'instagram, is_public, is_verified, linkedin, name, offer, phase, seek, status, website', 'i: authenticated nach erneutem Teil 1';
end $$;
set role anon;
do $$ begin
  assert (select count(*) from (select id, name, avatar_path from public.profiles where status <> 'rejected' order by created_at) t) = 5,
    'i: Abfrage der Mitgliederseite ohne Konto';
end $$;
reset role;

-- j) Neue Spalte
alter table public.profiles add column neu_intern text not null default 'geheim';
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
select pg_temp.denied(2, 'select neu_intern from public.profiles');
select pg_temp.login(2);
do $$ begin
  assert (select neu_intern from public.get_my_profile()) = 'geheim', 'j: get_my_profile() liefert die neue Spalte der eigenen Zeile';
end $$;
select pg_temp.logout();

-- k) Die Migration ist eine eigene Transaktion (begin/commit); der Abbruch wird deshalb über das Ergebnis geprüft.
--    Vor jedem Lauf bekommt authenticated direkt das Leserecht auf plan. Ein durchgelaufener revoke hätte es entfernt:
--    Steht es danach noch da, ist die ganze Migration zurückgerollt. Die erwarteten Fehler erscheinen in der Ausgabe.
create function pg_temp.abgebrochen(fall text) returns void language plpgsql as $$
begin
  assert has_column_privilege('authenticated', 'public.profiles', 'plan', 'select'), fall || ': Migration hätte abbrechen müssen';
end $$;

-- k1) interne Spalte über PUBLIC lesbar
grant select (is_admin) on public.profiles to public;
grant select (plan) on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k1 Leserecht über PUBLIC');
revoke select (is_admin) on public.profiles from public;

-- k2) Teil 1 fehlt: anon liest die ganze Tabelle
grant select on public.profiles to anon;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k2 anon liest die Tabelle');
revoke select on public.profiles from anon;
grant select (id, name, headline, avatar_path, banner_path, status, created_at) on public.profiles to anon;

-- k3) authenticated darf eine interne Spalte ändern
grant update (is_admin) on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k3 update (is_admin)');
revoke update (is_admin) on public.profiles from authenticated;

-- k3c) update auf Spalten, die keine selbst gepflegten Inhaltsspalten sind: is_verified (direkt / über PUBLIC), status
grant update (is_verified) on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k3c update (is_verified)');
revoke update (is_verified) on public.profiles from authenticated;
grant update (is_verified) on public.profiles to public;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k3c update (is_verified) über PUBLIC');
revoke update (is_verified) on public.profiles from public;
grant update (status) on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k3c update (status)');
revoke update (status) on public.profiles from authenticated;

-- k3b) Update-Recht auf die ganze Tabelle schließt die internen Spalten ein
grant update on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k3b update auf die ganze Tabelle');
revoke update on public.profiles from authenticated;
grant update (name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public,
              avatar_path, banner_path, avatar_item) on public.profiles to authenticated;

-- k4) Abweichendes Update-Recht vorher (avatar_item fehlt, 13 Spalten): KEIN Abbruch, Stand bleibt genau so
revoke update (avatar_item) on public.profiles from authenticated;
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
do $$ begin
  assert not has_column_privilege('authenticated', 'public.profiles', 'plan', 'select'), 'k4: Migration ist durchgelaufen';
  assert pg_temp.cols('authenticated', 'update') = 'about, avatar_path, banner_path, category, headline, instagram, '
    || 'is_public, linkedin, name, offer, phase, seek, website', 'k4: Update-Recht unverändert (13), ist: ' || pg_temp.cols('authenticated', 'update');
  assert has_column_privilege('authenticated', 'public.profiles', 'avatar_item', 'select'), 'k4: avatar_item bleibt lesbar';
end $$;
grant update (avatar_item) on public.profiles to authenticated;
grant select (plan) on public.profiles to authenticated;

-- k5) authenticated darf löschen
grant delete on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k5 delete');
revoke delete on public.profiles from authenticated;

-- k6) eine Policy einer anderen Tabelle liest eine gesperrte Spalte
create policy "Nur an Admins" on public.messages as restrictive for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = recipient_id and p.is_admin));
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k6 fremde Policy liest is_admin');
drop policy "Nur an Admins" on public.messages;

-- k7) anon darf get_my_profile() ausführen: hier über ein Recht an einer Rolle, in der anon Mitglied ist
--     (das revoke der Migration nimmt nur PUBLIC und anon selbst das Recht).
create role test_gruppe nologin;
grant test_gruppe to anon;
grant execute on function public.get_my_profile() to test_gruppe;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k7 anon führt get_my_profile() aus');
revoke execute on function public.get_my_profile() from test_gruppe;
revoke test_gruppe from anon;
drop role test_gruppe;

-- k8) eine Voraussetzung fehlt (Limit-Funktion): Abbruch, bevor etwas angelegt wird
alter function public.banner_video_limit_bytes(text, boolean) rename to banner_video_limit_bytes_weg;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('k8 Voraussetzung fehlt');
alter function public.banner_video_limit_bytes_weg(text, boolean) rename to banner_video_limit_bytes;

-- Gegenprobe zu k: Ohne Störung läuft die Migration durch und nimmt das Recht auf plan zurück.
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
select pg_temp.denied(2, 'select plan from public.profiles');
do $$ begin
  assert pg_temp.cols('authenticated', 'select') = 'about, avatar_item, avatar_path, banner_path, category, created_at, headline, id, '
    || 'instagram, is_public, is_verified, linkedin, name, offer, phase, seek, status, website',
    'Endstand: authenticated liest genau die 18 Spalten, ist: ' || pg_temp.cols('authenticated', 'select');
  assert pg_temp.cols('anon', 'select') = 'avatar_path, banner_path, created_at, headline, id, name, status', 'Endstand: anon';
end $$;
insert into pg_temp.matrizen values ('endstand', pg_temp.matrix());
do $$ begin
  assert (select m from pg_temp.matrizen where wann = 'endstand') = (select m from pg_temp.matrizen where wann = 'vorher'),
    'Endstand: Upload-Matrix wie vorher';
end $$;

-- L) Live-Fall OHNE avatar_item
--    profiles neu aufbauen wie die laufende Datenbank (Stand 2026-12-02): 24 Spalten in deren Reihenfolge, kein
--    avatar_item; authenticated liest die ganze Tabelle und ändert 13 Spalten; anon wie vor Teil 1 (ganze Tabelle).
--    drop … cascade entfernt auch get_my_profile() (Rückgabetyp) und die Policies, die profiles lesen.
drop table public.profiles cascade;
delete from storage.objects;
delete from public.messages;
create table public.profiles (
  id uuid primary key, name text not null default '', headline text not null default '', about text not null default '',
  phase text, category text, offer text, seek text, linkedin text, instagram text, website text,
  is_public boolean not null default true, status text not null default 'pending', is_admin boolean not null default false,
  created_at timestamptz not null default now(), avatar_path text, is_verified boolean not null default false,
  is_beta_tester boolean not null default false, banned boolean not null default false, banned_until timestamptz,
  review_locked boolean not null default false, is_premium boolean not null default false, banner_path text,
  plan text not null default 'Free');
do $$ begin
  assert (select string_agg(attname, ', ' order by attnum) from pg_attribute
           where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped)
         = 'id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public, status, is_admin, '
           || 'created_at, avatar_path, is_verified, is_beta_tester, banned, banned_until, review_locked, is_premium, banner_path, plan',
    'L: Nachbau hat die 24 Spalten der laufenden Datenbank';
  assert to_regprocedure('public.get_my_profile()') is null, 'L: get_my_profile() ist wie live nicht da';
end $$;
alter table public.profiles enable row level security;
create policy "Profile lesen" on public.profiles for select to anon, authenticated
  using (id = (select auth.uid())
         or (not public.ban_active(banned, banned_until) and status = 'approved')
         or (select public.is_admin()));
create policy "2FA erzwingen" on public.profiles as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
create policy "Eigenes Profil bearbeiten" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public,
              avatar_path, banner_path) on public.profiles to authenticated;
-- Policies, die der cascade mitgenommen hat, in der Fassung VOR der Migration
create policy "Xyntal Profilbilder lesen" on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatars' and exists (select 1 from public.profiles p where p.avatar_path = objects.name));
create policy "Xyntal Banner lesen" on storage.objects for select to anon, authenticated
  using (bucket_id = 'banners' and exists (select 1 from public.profiles p where p.banner_path = objects.name));
do $$ declare p record; begin for p in select ddl from pg_temp.alte_policies loop execute p.ddl; end loop; end $$;
create policy "Nachrichten senden" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid())
              and exists (select 1 from public.profiles p where p.id = recipient_id and p.status <> 'rejected'));
do $$ begin
  assert (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT'
             and with_check ~ '\mprofiles\M') = 3, 'L: die drei alten Upload-Policies sind wieder da';
end $$;
insert into public.profiles (id, name, about, avatar_path, banner_path, status, is_admin, is_premium, plan, is_beta_tester, banned, banned_until, review_locked) values
  ('00000000-0000-0000-0000-000000000001', 'Ada', 'Über Ada', '00000000-0000-0000-0000-000000000001/a.jpg', '00000000-0000-0000-0000-000000000001/b.jpg', 'approved', true,  true,  'Free', true,  false, null, false),
  ('00000000-0000-0000-0000-000000000002', 'Ben', 'Über Ben', '00000000-0000-0000-0000-000000000002/a.jpg', null, 'approved', false, false, 'Free', false, false, null, true),
  ('00000000-0000-0000-0000-000000000003', 'Cem', '', null, null, 'approved', false, true,  'Plus', false, false, null, false),
  ('00000000-0000-0000-0000-000000000004', 'Dia', '', '00000000-0000-0000-0000-000000000004/a.jpg', null, 'approved', false, true,  'Plus', false, true,  null, false),
  ('00000000-0000-0000-0000-000000000005', 'Eli', '', null, null, 'approved', false, false, 'Free', false, true,  now() - interval '1 day', false),
  ('00000000-0000-0000-0000-000000000006', 'Fay', '', null, null, 'approved', false, true,  'Pro',  false, false, null, false),
  ('00000000-0000-0000-0000-000000000007', 'Gus', '', null, null, 'approved', true,  true,  'Free', false, true,  now() + interval '1 day', false);
insert into storage.objects (bucket_id, name) values
  ('avatars', '00000000-0000-0000-0000-000000000001/a.jpg'), ('avatars', '00000000-0000-0000-0000-000000000004/a.jpg'),
  ('avatars', 'niemand.jpg'), ('banners', '00000000-0000-0000-0000-000000000001/b.jpg');

select pg_temp.login(2);
do $$ begin
  assert (select array_agg(name order by name) from public.profiles where is_admin) = array['Ada'], 'L vorher: Ben liest, wer Admin ist';
end $$;
select pg_temp.logout();
insert into pg_temp.matrizen values ('L vorher', pg_temp.matrix());
delete from storage.objects where metadata is not null;

\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\i supabase/migrations/20261202120000_profiles_spalten_anon.sql
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql

do $$ begin
  assert pg_temp.cols('authenticated', 'select') = 'about, avatar_path, banner_path, category, created_at, headline, id, '
    || 'instagram, is_public, is_verified, linkedin, name, offer, phase, seek, status, website',
    'L: authenticated liest genau die 17 Spalten, ist: ' || pg_temp.cols('authenticated', 'select');
  assert pg_temp.cols('authenticated', 'update') = 'about, avatar_path, banner_path, category, headline, instagram, '
    || 'is_public, linkedin, name, offer, phase, seek, website', 'L: Update-Recht unverändert (13), ist: ' || pg_temp.cols('authenticated', 'update');
  assert pg_temp.cols('anon', 'select') = 'avatar_path, banner_path, created_at, headline, id, name, status', 'L: anon liest die sieben Spalten';
  assert not has_table_privilege('authenticated', 'public.profiles', 'select'), 'L: kein Leserecht auf die ganze Tabelle';
end $$;
select pg_temp.denied(2, 'select * from public.profiles');
select pg_temp.denied(2, format('select %I from public.profiles', c)),
       pg_temp.denied(2, format('select id from public.profiles where %I is not null', c)),
       pg_temp.denied(2, format('update public.profiles set %I = %I where id = auth.uid()', c, c))
  from unnest(array['is_admin', 'is_premium', 'plan', 'is_beta_tester', 'banned', 'banned_until', 'review_locked']) c;
select pg_temp.login(2);
do $$
declare r record; n int;
begin
  select count(*) into n from (
    select id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, avatar_path, banner_path,
           is_public, status, created_at, is_verified from public.profiles) t;
  assert n = 5, 'L: die 17 Spalten sind lesbar, Zeilenregel wirkt';
  assert (select is_admin = false and review_locked and plan = 'Free' from public.get_my_profile()), 'L: get_my_profile() liefert die eigene Zeile';
  update public.profiles set headline = 'Neu' where id = auth.uid()
    returning id, name, headline, about, phase, category, offer, seek, linkedin, instagram, website, is_public, status into r;
  assert r.headline = 'Neu', 'L: eigene Inhaltsspalte ändern, Rückgabe wie in profil.js';
end $$;
select pg_temp.logout();
insert into pg_temp.matrizen values ('L nachher', pg_temp.matrix());
do $$ begin
  assert (select m from pg_temp.matrizen where wann = 'L vorher') = (select m from pg_temp.matrizen where wann = 'vorher'),
    E'L: Upload-Matrix vorher wie im Fall mit avatar_item:\n' || (select m from pg_temp.matrizen where wann = 'L vorher');
  assert (select m from pg_temp.matrizen where wann = 'L nachher') = (select m from pg_temp.matrizen where wann = 'L vorher'),
    E'L: Upload-Matrix nachher wie vorher:\n' || (select m from pg_temp.matrizen where wann = 'L nachher');
end $$;
delete from storage.objects where metadata is not null;

-- L-k) Selbstprüfung greift auch ohne avatar_item
grant select (plan) on public.profiles to authenticated;
grant update (is_admin) on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('L-k3 update (is_admin)');
revoke update (is_admin) on public.profiles from authenticated;
grant update (is_verified) on public.profiles to public;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('L-k3c update (is_verified) über PUBLIC');
revoke update (is_verified) on public.profiles from public;
grant update (status) on public.profiles to authenticated;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('L-k3c update (status)');
revoke update (status) on public.profiles from authenticated;
grant select (is_premium) on public.profiles to public;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('L-k1 Leserecht über PUBLIC');
revoke select (is_premium) on public.profiles from public;
-- Der Sollwert kennt avatar_item nur, wenn es die Spalte gibt: eine zusätzlich lesbare Inhaltsspalte bricht ab.
alter table public.profiles add column avatar_item_x text;
grant select (avatar_item_x) on public.profiles to public;
\set ON_ERROR_STOP off
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\set ON_ERROR_STOP on
select pg_temp.abgebrochen('L-k Zusatzspalte über PUBLIC lesbar');
revoke select (avatar_item_x) on public.profiles from public;
alter table public.profiles drop column avatar_item_x;

-- L-k4) Abweichendes Update-Recht vorher (12 Spalten, banner_path fehlt): läuft durch, bleibt genau so
revoke update (banner_path) on public.profiles from authenticated;
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
do $$ begin
  assert not has_column_privilege('authenticated', 'public.profiles', 'plan', 'select'), 'L-k4: Migration ist durchgelaufen';
  assert pg_temp.cols('authenticated', 'update') = 'about, avatar_path, category, headline, instagram, '
    || 'is_public, linkedin, name, offer, phase, seek, website', 'L-k4: Update-Recht unverändert (12), ist: ' || pg_temp.cols('authenticated', 'update');
end $$;
grant update (banner_path) on public.profiles to authenticated;
\i supabase/migrations/20261203120000_profiles_spalten_authenticated.sql
do $$ begin
  assert pg_temp.cols('authenticated', 'select') = 'about, avatar_path, banner_path, category, created_at, headline, id, '
    || 'instagram, is_public, is_verified, linkedin, name, offer, phase, seek, status, website', 'L Endstand: 17 Spalten';
  assert pg_temp.cols('authenticated', 'update') = 'about, avatar_path, banner_path, category, headline, instagram, '
    || 'is_public, linkedin, name, offer, phase, seek, website', 'L Endstand: 13 Update-Spalten';
end $$;

select 'profiles_spalten_authenticated: alle Prüfungen bestanden' as ergebnis;
