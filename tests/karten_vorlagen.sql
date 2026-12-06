-- Vorlagen für Xyntal-Karten (20261218120000_karten_vorlagen.sql). Ausschließlich separate leere lokale DB.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/karten_vorlagen.sql
-- Die Voraussetzungen (Effekte, aktive Mitglieder, 2FA, Inhaltsfilter) sind hier vereinfacht nachgebaut.
\set ON_ERROR_STOP on
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create extension if not exists pgcrypto;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
grant usage on schema private to anon, authenticated;

create table public.profiles(id uuid primary key, status text default 'approved', is_premium boolean default false,
  is_admin boolean default false, banned boolean default false, banned_until timestamptz);
create table public.waitlist_cards(id bigint generated always as identity primary key, user_id uuid, handle text, name text,
  design jsonb check (design is null or (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 1000)),
  is_public boolean default true, created_at timestamptz default now());
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b, false) and (u is null or u > now()) $$;
create function private.member_active(p uuid) returns boolean language sql stable as $$
  select exists (select 1 from public.profiles where id = p and status <> 'rejected' and not public.ban_active(banned, banned_until)) $$;
create function public.mfa_ok() returns boolean language sql stable as $$ select coalesce(current_setting('test.mfa', true), 'on') = 'on' $$;
create function public.is_admin() returns boolean language sql stable as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) $$;
create function public.content_problem(p text) returns text language sql stable as $$
  select case when lower(coalesce(p, '')) like '%schimpf%' then 'beleidigung' end $$;
create function public.handle_lookalike(a text, b text) returns boolean language sql immutable as $$ select a = b $$;
-- Effekte wie 20261210120000_karten_effekte.sql, Stand: Paid alles, sonst none/tilt
create function public.card_effects() returns table (effect text, tier text) language sql immutable as $$
  select * from (values ('none','free'),('tilt','free'),('network','profile'),('aurora','profile'),('holo','invite'),('edge','invite')) v(effect, tier) $$;
create function private.card_effects_state(p uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('unlocked', case when (select is_premium from public.profiles where id = p)
    then '["none","tilt","network","aurora","holo","edge"]'::jsonb else '["none","tilt"]'::jsonb end) $$;
create table public.member_trust(user_id uuid primary key, level smallint not null default 0);
create table public.member_badges(user_id uuid, badge text, tier smallint);

\i supabase/migrations/20261218120000_karten_vorlagen.sql
\i supabase/migrations/20261218120000_karten_vorlagen.sql
\i supabase/migrations/20261219120000_vorlagen_korrektur.sql

-- 1 frei · 2 Paid · 3 Vorbild · 4 mythisch · 5 gesperrt · 6..8 Melder · 9 Admin · 10 ohne Wunsch-Link
insert into auth.users select ('00000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid from generate_series(1, 10) i;
insert into public.profiles(id) select id from auth.users;
update public.profiles set is_premium = true where id = '00000000-0000-0000-0000-000000000002';
update public.profiles set banned = true where id = '00000000-0000-0000-0000-000000000005';
update public.profiles set is_admin = true, is_premium = true where id = '00000000-0000-0000-0000-000000000009';
insert into public.member_trust values ('00000000-0000-0000-0000-000000000003', 4);
insert into public.member_badges values ('00000000-0000-0000-0000-000000000004', 'fels', 5);
insert into public.waitlist_cards(user_id, handle, name, design)
  select id, case when id = '00000000-0000-0000-0000-000000000010' then null else 'user' || right(id::text, 2) end, 'Name ' || right(id::text, 2),
         '{"theme":"ocean","banner":"image","effect":"none","order":["place"],"off":[]}'
    from auth.users;

create function pg_temp.als(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
  execute case when p is null then 'set role anon' else 'set role authenticated' end;
end $$;
grant execute on function pg_temp.als(uuid) to anon, authenticated;
-- Nachschlagen in den Tabellen auch als authenticated/anon (die Tabellen selbst sind für sie gesperrt)
create function pg_temp.tid(p text) returns uuid language sql stable security definer as $$
  select id from public.card_templates where slug = p or name = p $$;
create function pg_temp.t(p uuid) returns public.card_templates language sql stable security definer as $$
  select * from public.card_templates where id = p $$;
create function pg_temp.nreports(p uuid) returns bigint language sql stable security definer as $$
  select count(*) from public.card_template_reports where template_id = p $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ---------- Hintergründe: Wächter ----------
do $$ declare d jsonb; begin
  -- frei: grain ja, stardust nein
  update public.waitlist_cards set design = design || '{"bg":"grain"}' where user_id = '00000000-0000-0000-0000-000000000001';
  update public.waitlist_cards set design = design || '{"bg":"stardust"}' where user_id = '00000000-0000-0000-0000-000000000001';
  select design into d from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000001';
  assert d ->> 'bg' = 'grain', 'frei: stardust muss auf grain zurückfallen, ist ' || (d ->> 'bg');
  -- ohne bg (App) bleibt der alte
  update public.waitlist_cards set design = '{"theme":"mono"}' where user_id = '00000000-0000-0000-0000-000000000001';
  select design into d from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000001';
  assert d ->> 'bg' = 'grain' and d ->> 'theme' = 'mono', 'bg muss ohne Schlüssel stehen bleiben';
  -- unbekannt → none
  update public.waitlist_cards set design = design || '{"bg":"quatsch"}' where user_id = '00000000-0000-0000-0000-000000000001';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000001') = 'none', 'unbekannt → none';
  -- Paid: stardust ja, prism nein
  update public.waitlist_cards set design = design || '{"bg":"stardust"}' where user_id = '00000000-0000-0000-0000-000000000002';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') = 'stardust', 'Paid: stardust';
  update public.waitlist_cards set design = design || '{"bg":"prism"}' where user_id = '00000000-0000-0000-0000-000000000002';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') = 'stardust', 'Paid: kein prism';
  -- Vorbild: prism und Paid-Hintergründe; mythisch: mythos, aber kein stardust
  update public.waitlist_cards set design = design || '{"bg":"prism"}' where user_id = '00000000-0000-0000-0000-000000000003';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000003') = 'prism', 'Vorbild: prism';
  update public.waitlist_cards set design = design || '{"bg":"veil"}' where user_id = '00000000-0000-0000-0000-000000000003';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000003') = 'veil', 'Vorbild: veil';
  update public.waitlist_cards set design = design || '{"bg":"mythos"}' where user_id = '00000000-0000-0000-0000-000000000004';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000004') = 'mythos', 'mythisch: mythos';
  update public.waitlist_cards set design = design || '{"bg":"stardust"}' where user_id = '00000000-0000-0000-0000-000000000004';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000004') = 'mythos', 'mythisch: kein stardust';
  -- Karte ohne Konto: nur frei
  insert into public.waitlist_cards(handle, design) values ('ohnekonto', '{"bg":"stardust"}');
  assert (select design ->> 'bg' from public.waitlist_cards where handle = 'ohnekonto') = 'none', 'ohne Konto: none';
  -- Paid fällt weg: gespeicherter Hintergrund bleibt bei anderen Änderungen stehen
  update public.profiles set is_premium = false where id = '00000000-0000-0000-0000-000000000002';
  update public.waitlist_cards set design = design || '{"theme":"sunset","bg":"stardust"}' where user_id = '00000000-0000-0000-0000-000000000002';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') = 'stardust', 'gespeichert bleibt';
  update public.profiles set is_premium = true where id = '00000000-0000-0000-0000-000000000002';
  update public.waitlist_cards set design = design || '{"order":["place"]}' where user_id = '00000000-0000-0000-0000-000000000001';
end $$;

select pg_temp.als('00000000-0000-0000-0000-000000000003');
do $$ begin assert public.my_card_backgrounds() ?& array['none','grain','lines','stardust','holo','horizon','prism','eclipse'] and not (public.my_card_backgrounds() ? 'mythos'), 'my_card_backgrounds Vorbild'; end $$;
reset role;

-- ---------- Offizielle Vorlagen ----------
select pg_temp.als(null);
do $$ declare r jsonb; it jsonb; begin
  r := public.list_card_templates();
  assert (r ->> 'total')::int = 100, '100 offizielle, sind ' || (r ->> 'total');
  assert r -> 'items' -> 0 ->> 'slug' = 'xyntal-holo' and r -> 'items' -> 1 ->> 'slug' = 'xyntal-synthwave', 'feste Reihenfolge ' || (r -> 'items' -> 0 ->> 'slug');
  assert public.get_card_template('xyntal-finsternis') -> 'requires' ? 'trust4', 'Finsternis braucht Vorbild';
  assert jsonb_array_length(public.get_card_template('xyntal-schraffur') -> 'requires') = 0, 'Schraffur ist frei';
  assert public.get_card_template('xyntal-polarlicht') -> 'locked' ? 'bg', 'Gast: Polarlicht-Hintergrund gesperrt';
  r := public.list_card_templates(p_access => 'free');
  for it in select * from jsonb_array_elements(r -> 'items') loop
    assert jsonb_array_length(it -> 'requires') = 0 and jsonb_array_length(it -> 'locked') = 0, 'frei heißt ohne Stufe: ' || (it ->> 'slug');
  end loop;
  r := public.get_card_template('xyntal-prisma');
  assert r -> 'requires' ? 'trust4' and r -> 'locked' ? 'bg' and r -> 'locked' ? 'effect' and r -> 'locked' ? 'banner', 'Gast: prisma gesperrt ' || r::text;
  assert (r ->> 'official')::boolean and r -> 'creator' = 'null'::jsonb, 'offiziell ohne Ersteller';
  r := public.list_card_templates(p_query => 'sternenstaub');
  assert (r ->> 'total')::int = 1, 'Suche';
  r := public.list_card_templates(p_tag => 'tech', p_limit => 1);
  assert (r ->> 'total')::int = 14 and jsonb_array_length(r -> 'items') = 1, 'Kategorie + limit ' || (r ->> 'total');
end $$;
-- Gäste dürfen nicht schreiben
do $$ begin
  begin perform public.like_card_template(gen_random_uuid()); assert false, 'anon like';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------- Teilen ----------
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ declare r jsonb; begin
  r := public.share_card_template('Mein Look', 'Kühl und ruhig', array['tech', 'dark']);
  assert r ->> 'status' = 'published' and (r ->> 'mine')::boolean, 'geteilt ' || r::text;
  assert r -> 'design' ->> 'banner' = 'theme', 'eigenes Bild wird nie geteilt';
  assert not (r -> 'design' ? 'order') and not (r -> 'design' ? 'off'), 'keine Anordnung der eigenen Felder';
  assert r ->> 'slug' ~ '^mein-look-[0-9a-f]{6}$', 'slug ' || (r ->> 'slug');
  assert r -> 'creator' ->> 'handle' = 'user02', 'Ersteller';
  begin perform public.share_card_template('Schimpfwort', '', '{}'); assert false, 'Filter';
  exception when raise_exception then assert sqlerrm like 'XYNTAL_MODERATION:%'; end;
  begin perform public.share_card_template('Ok', 'nett', array['unbekannt']); assert false, 'tags';
  exception when invalid_parameter_value then null; end;
  begin perform public.share_card_template('X', '', '{}'); assert false, 'zu kurz';
  exception when invalid_parameter_value then null; end;
  perform public.share_card_template('Zwei', '', '{}');
  perform public.share_card_template('Drei', '', '{}');
  begin perform public.share_card_template('Vier', '', '{}'); assert false, '3 je Tag';
  exception when program_limit_exceeded then null; end;
  assert jsonb_array_length(public.my_card_templates()) = 3, 'drei eigene';
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000010');
do $$ begin
  begin perform public.share_card_template('Ohne Link', '', '{}'); assert false, 'ohne Wunsch-Link';
  exception when no_data_found then null; end;
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000005');
do $$ begin
  begin perform public.share_card_template('Gesperrt', '', '{}'); assert false, 'gesperrt';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set test.mfa = 'off';
select pg_temp.als('00000000-0000-0000-0000-000000000001');
do $$ begin
  begin perform public.share_card_template('Ohne 2FA', '', '{}'); assert false, 'mfa';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set test.mfa = 'on';

-- ---------- Übernehmen ----------
select pg_temp.als('00000000-0000-0000-0000-000000000001');
do $$ declare r jsonb; v_id uuid; begin
  v_id := pg_temp.tid('xyntal-sternenstaub');
  r := public.apply_card_template(v_id, null);
  assert r -> 'applied' = '["colors","shape"]'::jsonb or (r -> 'applied') @> '["colors","shape"]', 'frei: Farben, Form ' || r::text;
  assert r -> 'skipped' @> '["banner","bg"]', 'frei: Banner (stars) und bg gesperrt ' || r::text;
  assert r -> 'design' ->> 'theme' = 'custom' and r -> 'design' ->> 'c2' = '#2B3A78', 'Farben übernommen';
  assert r -> 'design' -> 'order' = '["place"]'::jsonb, 'eigene Anordnung bleibt';
  assert r -> 'design' ->> 'bg' = 'none', 'bg nicht übernommen';
  assert (pg_temp.t(v_id)).uses = 1, 'Nutzung gezählt';
  perform public.apply_card_template(v_id, array['colors']);
  assert (pg_temp.t(v_id)).uses = 1, 'nur einmal je Konto';
  begin perform public.apply_card_template(v_id, array['quatsch']); assert false, 'Teile';
  exception when invalid_parameter_value then null; end;
  -- Teile einzeln
  v_id := pg_temp.tid('xyntal-daemmerung');
  r := public.apply_card_template(v_id, array['bg', 'effect']);
  assert r -> 'applied' @> '["bg","effect"]' and r -> 'design' ->> 'bg' = 'dusk' and r -> 'design' ->> 'effect' = 'tilt', 'bg+effekt ' || r::text;
  assert r -> 'design' ->> 'theme' = 'custom', 'Farben unverändert';
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ declare r jsonb; begin
  r := public.apply_card_template(pg_temp.tid('xyntal-sternenstaub'), null);
  assert jsonb_array_length(r -> 'skipped') = 0 and r -> 'design' ->> 'bg' = 'stardust' and r -> 'design' ->> 'banner' = 'stars', 'Paid: alles ' || r::text;
  assert public.get_card_template('xyntal-mythos') -> 'locked' = '["bg"]'::jsonb, 'Paid: mythos nur bg gesperrt';
end $$;
reset role;

-- ---------- Gefällt mir, Melden, Admin ----------
select pg_temp.als('00000000-0000-0000-0000-000000000001');
do $$ declare r jsonb; v_id uuid; begin
  v_id := pg_temp.tid('Mein Look');
  r := public.like_card_template(v_id);
  assert (r ->> 'liked')::boolean and (r ->> 'likes')::int = 1, 'like';
  assert (public.get_card_template((pg_temp.t(v_id)).slug) ->> 'liked')::boolean, 'liked sichtbar';
  r := public.like_card_template(v_id);
  assert not (r ->> 'liked')::boolean and (r ->> 'likes')::int = 0, 'unlike';
  perform public.like_card_template(v_id);
  begin perform public.report_card_template(pg_temp.tid('xyntal-papier'), 'spam'); assert false, 'offiziell';
  exception when invalid_parameter_value then null; end;
  perform public.report_card_template(v_id, 'spam');
  perform public.report_card_template(v_id, 'spam');
  assert pg_temp.nreports(v_id) = 1, 'eine Meldung je Konto';
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ begin
  begin perform public.like_card_template(pg_temp.tid('Mein Look')); assert false, 'eigene';
  exception when invalid_parameter_value then null; end;
  begin perform public.admin_card_template_reports(); assert false, 'kein Admin';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000006');
select public.report_card_template(pg_temp.tid('Mein Look'), 'inappropriate');
reset role;
do $$ begin assert (select status from public.card_templates where name = 'Mein Look') = 'published', 'zwei Meldungen reichen nicht'; end $$;
select pg_temp.als('00000000-0000-0000-0000-000000000007');
select public.report_card_template(pg_temp.tid('Mein Look'), 'other');
reset role;
do $$ begin assert (select status from public.card_templates where name = 'Mein Look') = 'hidden', 'drei Meldungen blenden aus'; end $$;
select pg_temp.als(null);
do $$ begin
  assert (public.list_card_templates(p_source => 'community') ->> 'total')::int = 2, 'ausgeblendet nicht in der Galerie';
  assert public.get_card_template((pg_temp.t(pg_temp.tid('Mein Look'))).slug) is null, 'ausgeblendet: Seite leer';
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ declare r jsonb; begin
  r := public.my_card_templates();
  assert exists (select 1 from jsonb_array_elements(r) x where x ->> 'status' = 'hidden'), 'Besitzer sieht hidden';
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000009');
do $$ declare r jsonb; v_id uuid; begin
  v_id := pg_temp.tid('Mein Look');
  r := public.admin_card_template_reports();
  assert jsonb_array_length(r) = 1 and (r -> 0 ->> 'reports')::int = 3 and (r -> 0 -> 'reasons' ->> 'spam')::int = 1, 'Admin-Liste ' || r::text;
  assert public.admin_set_card_template_status(v_id, 'published'), 'wiederherstellen';
  assert jsonb_array_length(public.admin_card_template_reports()) = 0, 'geprüft: leer';
end $$;
reset role;
-- nach der Prüfung zählen nur neue Meldungen
select pg_temp.als('00000000-0000-0000-0000-000000000008');
select public.report_card_template(pg_temp.tid('Mein Look'), 'spam');
reset role;
do $$ begin assert (select status from public.card_templates where name = 'Mein Look') = 'published', 'alte Meldungen zählen nicht mehr'; end $$;

-- Gesperrter Besitzer: Vorlagen verschwinden
update public.profiles set banned = true where id = '00000000-0000-0000-0000-000000000002';
select pg_temp.als(null);
do $$ begin assert (public.list_card_templates(p_source => 'community') ->> 'total')::int = 0, 'gesperrt: weg'; end $$;
reset role;
update public.profiles set banned = false where id = '00000000-0000-0000-0000-000000000002';

-- Sortierung: beliebt zuerst
select pg_temp.als(null);
do $$ declare r jsonb; begin
  r := public.list_card_templates(p_sort => 'popular', p_limit => 2);
  -- Likes zählen zuerst: Mein Look (1 Gefällt mir) vor Sternenstaub (0 Likes, 2 Nutzungen)
  assert r -> 'items' -> 0 ->> 'name' = 'Mein Look' and r -> 'items' -> 1 ->> 'slug' = 'xyntal-sternenstaub', 'beliebteste zuerst ' || (r -> 'items')::text;
  r := public.list_card_templates(p_sort => 'new', p_limit => 1);
  assert not (r -> 'items' -> 0 ->> 'official')::boolean, 'neueste zuerst (Mitglieder-Vorlagen sind jünger als die offiziellen)';
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000001');
do $$ begin
  assert (public.like_card_template(pg_temp.tid('xyntal-polarlicht')) ->> 'liked')::boolean, 'offizielle Vorlage lässt sich liken';
  assert public.list_card_templates(p_sort => 'popular', p_limit => 3) -> 'items' -> 0 ->> 'slug' = 'xyntal-polarlicht', 'Like hebt die Vorlage nach oben';
end $$;
reset role;

-- Wunsch-Link „vorlagen“ ist reserviert (in der echten DB hängt der Trigger schon an waitlist_cards)
create trigger test_reject_page_handles before insert on public.waitlist_cards for each row execute function public.reject_page_handles();
do $$ begin
  begin insert into public.waitlist_cards(handle) values ('vorlagen'); assert false, 'vorlagen reserviert';
  exception when check_violation then null; end;
end $$;

-- Löschen
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ begin
  assert public.delete_my_card_template(pg_temp.tid('Zwei')), 'löschen';
  assert not public.delete_my_card_template(pg_temp.tid('xyntal-papier')), 'offizielle nicht';
end $$;
reset role;

-- Bild-Motive (20261220120000_karten_motive.sql): 40 Hintergründe „m-…“ und 40 Foto-Vorlagen, vorn in der Reihenfolge
\i supabase/migrations/20261220120000_karten_motive.sql
\i supabase/migrations/20261220120000_karten_motive.sql
do $$ begin
  assert (select count(*) from public.card_backgrounds() where bg like 'm-%') = 40, '40 Motive';
  assert (select tier from public.card_backgrounds() where bg = 'm-nebelwald') = 'free', 'Nebelwald frei';
  assert (select count(*) from public.card_templates where slug like 'xyntal-foto-%' and owner_id is null) = 40, '40 Foto-Vorlagen';
  assert (select design ->> 'bg' from public.card_templates where slug = 'xyntal-foto-sakura') = 'm-sakura';
end $$;
select pg_temp.als(null);
do $$ declare r jsonb; begin
  r := public.list_card_templates(p_source => 'official', p_limit => 3);
  assert (r ->> 'total')::int = 140, 'jetzt 140 offizielle ' || (r ->> 'total');
end $$;
reset role;
-- Ein Mitglied darf ein freies Motiv speichern, ein Plus-Motiv ohne Plus nicht
update public.waitlist_cards set design = design || '{"bg":"m-nebelwald"}' where user_id = '00000000-0000-0000-0000-000000000001';
do $$ begin assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000001') = 'm-nebelwald', 'freies Motiv gespeichert'; end $$;

-- Eigene Bilder (20261221120000_vorlagen_eigene_bilder.sql)
\i supabase/migrations/20261221120000_vorlagen_eigene_bilder.sql
\i supabase/migrations/20261221120000_vorlagen_eigene_bilder.sql
insert into storage.objects(bucket_id, name) values
  ('vorlagen-bilder', '00000000-0000-0000-0000-000000000009/11111111-1111-1111-1111-111111111111.webp'),
  ('vorlagen-bilder', '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222.webp');
do $$ begin
  assert (select tier from public.card_backgrounds() where bg = 'bild') = 'paid', 'bild ist Plus';
  assert (select public from storage.buckets where id = 'vorlagen-bilder'), 'Bucket öffentlich';
end $$;
-- Ohne Plus: kein eigenes Bild auf der Karte
update public.waitlist_cards set design = design || '{"bg":"bild","bgimg":"00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222.webp"}'
 where user_id = '00000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000001') = 'm-nebelwald', 'ohne Plus bleibt das Motiv';
  assert not (select design ? 'bgimg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000001'), 'kein bgimg ohne bild';
end $$;
select pg_temp.als('00000000-0000-0000-0000-000000000009');
do $$ declare r jsonb; ok boolean := false; begin
  begin perform public.share_card_template('Fremdbild', '', '{}', '00000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222.webp');
  exception when invalid_parameter_value then ok := true; end;
  assert ok, 'fremdes Bild abgelehnt';
  ok := false;
  begin perform public.share_card_template('Kein Bild', '', '{}', '00000000-0000-0000-0000-000000000009/33333333-3333-3333-3333-333333333333.webp');
  exception when invalid_parameter_value then ok := true; end;
  assert ok, 'fehlende Datei abgelehnt';
  r := public.share_card_template('Mein Foto', 'Eigenes Bild', '{}', '00000000-0000-0000-0000-000000000009/11111111-1111-1111-1111-111111111111.webp');
end $$;
reset role;
do $$ begin
  assert (select design ->> 'bg' from public.card_templates where id = pg_temp.tid('Mein Foto')) = 'bild', 'Vorlage mit bild';
  assert (select design ->> 'bgimg' from public.card_templates where id = pg_temp.tid('Mein Foto')) like '00000000-0000-0000-0000-000000000009/%', 'bgimg gespeichert';
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000009') is distinct from 'bild', 'eigene Karte unverändert';
end $$;
-- Ein anderes Plus-Mitglied übernimmt den Hintergrund samt Bild
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ begin
  perform public.apply_card_template(pg_temp.tid('Mein Foto'), array['bg']);
end $$;
reset role;
do $$ begin
  assert (select design ->> 'bg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') = 'bild', 'bild übernommen';
  assert (select design ->> 'bgimg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002')
         = '00000000-0000-0000-0000-000000000009/11111111-1111-1111-1111-111111111111.webp', 'bgimg übernommen';
end $$;
-- Speichern ohne bgimg behält das Bild, ein erfundener Pfad wird verworfen
update public.waitlist_cards set design = (design - 'bgimg') || '{"name":"x"}' where user_id = '00000000-0000-0000-0000-000000000002';
do $$ begin assert (select design ->> 'bgimg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') like '%1111.webp', 'bgimg bleibt'; end $$;
update public.waitlist_cards set design = design || '{"bgimg":"../../etc/passwd"}' where user_id = '00000000-0000-0000-0000-000000000002';
do $$ begin assert (select design ->> 'bgimg' from public.waitlist_cards where user_id = '00000000-0000-0000-0000-000000000002') like '%1111.webp', 'falscher Pfad verworfen'; end $$;

-- Aktuelle Nutzung (20261222120000_vorlagen_aktive_nutzung.sql)
\i supabase/migrations/20261222120000_vorlagen_aktive_nutzung.sql
\i supabase/migrations/20261222120000_vorlagen_aktive_nutzung.sql
do $$ begin
  -- Konto 2 hat von „Mein Foto“ nur den Hintergrund übernommen, die Farben passen nicht ⇒ zählt im Bestand nicht
  assert (pg_temp.t(pg_temp.tid('Mein Foto'))).uses = 0, 'Bestand: nur Teil übernommen ' || (pg_temp.t(pg_temp.tid('Mein Foto'))).uses;
  assert (select count(*) from public.card_template_uses where user_id = '00000000-0000-0000-0000-000000000002') = 0, 'Bestand bereinigt';
  assert not exists (select 1 from public.card_templates t where t.uses <> (select count(*) from public.card_template_uses u where u.template_id = t.id)), 'Zähler = Einträge';
end $$;
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ begin perform public.apply_card_template(pg_temp.tid('xyntal-polarlicht'), null); end $$;
reset role;
do $$ begin
  assert (pg_temp.t(pg_temp.tid('xyntal-polarlicht'))).uses = 1, 'übernommen ⇒ zählt';
end $$;
select pg_temp.als('00000000-0000-0000-0000-000000000002');
do $$ begin perform public.apply_card_template(pg_temp.tid('xyntal-foto-sakura'), null); end $$;
reset role;
do $$ begin
  assert (pg_temp.t(pg_temp.tid('xyntal-polarlicht'))).uses = 0, 'andere Vorlage übernommen ⇒ alte zählt nicht mehr';
  assert (pg_temp.t(pg_temp.tid('xyntal-foto-sakura'))).uses = 1, 'neue zählt';
end $$;
-- Nur der Name ändert sich: Nutzung bleibt; Farbe geändert: Nutzung endet
do $$ declare n int := (pg_temp.t(pg_temp.tid('xyntal-foto-sakura'))).uses; begin
  update public.waitlist_cards set name = 'Neu', design = design || '{"order":["place"]}' where user_id = '00000000-0000-0000-0000-000000000002';
  assert (pg_temp.t(pg_temp.tid('xyntal-foto-sakura'))).uses = n, 'Name/Reihenfolge ändert nichts';
  update public.waitlist_cards set design = design || '{"theme":"ocean"}' where user_id = '00000000-0000-0000-0000-000000000002';
  assert (pg_temp.t(pg_temp.tid('xyntal-foto-sakura'))).uses = n - 1, 'Aussehen geändert ⇒ keine Nutzung mehr';
end $$;

create function public.get_my_profile() returns setof public.profiles language sql stable as $$ select * from public.profiles where id = auth.uid() $$;
\i supabase/migrations/20261223120000_vorlagen_bilder_upload.sql
\i supabase/migrations/20261223120000_vorlagen_bilder_upload.sql
do $$ begin assert not exists (select 1 from pg_policies where policyname = 'Xyntal Vorlagenbild hochladen' and with_check like '%private.%'), 'keine private-Funktion in der Upload-Regel'; end $$;
-- 100 weitere Motive (20261224120000_karten_motive_2.sql), muss zuletzt laufen und lässt „bild“ und die alten 40 stehen
\i supabase/migrations/20261224120000_karten_motive_2.sql
\i supabase/migrations/20261224120000_karten_motive_2.sql
do $$ begin
  assert (select count(*) from public.card_backgrounds() where bg like 'm-%') = 140, '140 Motive ' || (select count(*) from public.card_backgrounds() where bg like 'm-%');
  assert exists (select 1 from public.card_backgrounds() where bg = 'bild'), 'bild bleibt';
  assert exists (select 1 from public.card_backgrounds() where bg = 'm-nebelwald'), 'alte Motive bleiben';
  assert (select count(*) from public.card_templates where slug like 'xyntal-motiv-%' and owner_id is null) = 100, '100 Motiv-Vorlagen';
end $$;
-- Themen (20261225120000_vorlagen_themen.sql)
\i supabase/migrations/20261225120000_vorlagen_themen.sql
\i supabase/migrations/20261225120000_vorlagen_themen.sql
do $$ begin
  assert not exists (select 1 from public.card_templates where topic is null), 'jede Vorlage hat ein Thema';
  assert (select topic from public.card_templates where slug = 'xyntal-motiv-k-mond') = 'krypto', 'Krypto';
  assert (select topic from public.card_templates where slug = 'xyntal-foto-nordlicht') = 'natur', 'Natur';
  assert (select count(distinct topic) from public.card_templates where owner_id is null) = 10, 'zehn Themen';
end $$;
select pg_temp.als(null);
do $$ declare r jsonb; begin
  r := public.list_card_templates(p_source => 'official', p_topic => 'business', p_limit => 3);
  assert (r ->> 'total')::int = 14, 'Business ' || (r ->> 'total');
  assert r -> 'items' -> 0 ->> 'topic' = 'business';
  r := public.list_card_templates(p_limit => 3);
  assert (r ->> 'total')::int >= 240;
end $$;
reset role;
select pg_temp.als('00000000-0000-0000-0000-000000000009');
do $$ declare r jsonb; ok boolean := false; begin
  r := public.share_card_template('Themenlook', '', '{}', null, 'krypto');
  assert r ->> 'topic' = 'krypto', 'Thema beim Teilen';
  begin perform public.share_card_template('Falsch', '', '{}', null, 'quatsch'); exception when others then ok := true; end;
  assert ok, 'unbekanntes Thema abgelehnt';
  r := public.share_card_template('Ohne Thema', '', '{tech}');
  assert r ->> 'topic' = 'tech', 'Thema aus Kategorie';
end $$;
reset role;
\echo 'karten_vorlagen: alle Prüfungen bestanden'
