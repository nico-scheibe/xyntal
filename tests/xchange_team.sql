-- Bewerbungen fürs Xchange-Team: public.xchange_team_applications und public.apply_for_xchange_team(...).
-- Gehört zu supabase/migrations/20261202130000_xchange_team_bewerbungen.sql, die hier aus dem Repo geladen wird
-- (zweimal, um zu zeigen, dass sie sich wiederholen lässt), und am Ende zu
-- supabase/migrations/20261202150000_xchange_team_nur_ueber_captcha.sql (ebenfalls zweimal).
--
-- ZUSAGEN:
--   a) anon reicht über die Funktion ein; Werte werden bereinigt (E-Mail klein, @ vor dem Discord-Namen weg,
--      Link ohne Schema bekommt https://, Erfahrungsfeld nur bei Moderation).
--   b) Ungültige Angaben lehnt die Funktion mit XCHANGE_TEAM_INVALID:<feld> ab – auch Moderation mit 16–17,
--      Design ohne Link, Links mit anderem Schema, fehlende Einwilligung.
--   c) Doppelte (gleiche Adresse und Rolle in 24 h), mehr als 4 je Adresse und der Honeypot: kein Fehler, keine Zeile.
--   d) Ab 200 Bewerbungen in 60 Minuten: XCHANGE_TEAM_RATE für alle. Darunter keine globale Bremse und keine
--      Stufe nach E-Mail-Domain (viele Bewerbungen derselben Domain gehen durch).
--   g) Leerraum: Name, Discord-Name, Motivation und Rollenantwort aus reinem (auch Unicode-)Leerraum werden
--      abgelehnt; Links mit „name@“ vor dem Host ebenfalls (Funktion und CHECK).
--   e) Kein direktes Einfügen, Lesen, Ändern oder Löschen für anon; Mitglied ohne Admin-Recht sieht 0 Zeilen und
--      ändert/löscht 0 Zeilen; Admin liest, setzt den Status und löscht. Auch ein Admin ändert nur die Spalte status.
--   f) Struktur: Zeilenschutz an, Funktion SECURITY DEFINER mit festem search_path, EXECUTE nur anon/authenticated
--      (Stand nach 20261202130000; a) bis g) prüfen die Funktion selbst und rufen sie deshalb noch als anon auf).
--   h) Nach 20261202150000: anon, authenticated und public haben kein EXECUTE mehr und bekommen „permission denied“;
--      service_role darf die Funktion ausführen (so ruft sie die Edge Function xchange-team-apply auf), hat aber
--      weiter kein Recht auf die Tabelle.
--   Ab hier supabase/migrations/20261206130000_xchange_team_discord.sql (zweimal):
--   i) Struktur: alte Signatur weg, neue mit p_user_id nur für service_role, neue Spalten, Altbestand bleibt gültig.
--   j) Neue Fassung: ohne/unbekanntes Konto XCHANGE_TEAM_LOGIN, ohne Discord XCHANGE_TEAM_NO_DISCORD, unbestätigte
--      E-Mail XCHANGE_TEAM_EMAIL_UNCONFIRMED, gesperrt XCHANGE_TEAM_INVALID:account. E-Mail, Discord-Kennung und
--      -Name kommen aus dem Konto. Feldprüfungen, Honeypot und Mengenbremse wie bisher.
--   k) Je Konto: gleiche Rolle in 24 h still ignoriert, höchstens 4 in 24 h.
--   l) Trigger: Wechsel auf angenommen/abgelehnt setzt decided_at und notify_attempts = 0.
--   n) Desktop-App: Verknüpfung aus xchange_app_links zählt (Website vor App; fremde Website-Kennung zählt nicht);
--      my_xchange_discord() nur für authenticated, nur das eigene Konto, ohne Discord-Kennung.
--   o) Ab supabase/migrations/20261209140000_xchange_team_service_role_lesen.sql (zweimal): service_role liest genau
--      user_id, role, status (Abfrage des Creator-Syncs), nicht email/name/discord_id/age_group, schreibt nichts;
--      anon und authenticated unverändert.
--   m) Bot: falscher/fehlender Schlüssel 42501; xchange_team_notices wählt genau die offenen Zeilen (älteste zuerst,
--      höchstens 50); xchange_team_notice_done mit done true/false; umentschieden → nichts; ungültige Angaben 22023.
--
-- NACHGEBILDET (vereinfacht): auth.uid(), auth.users, auth.identities, public.profiles (mit Sperre), public.ban_active(),
--   public.xchange_bot_keys, public.is_admin() ohne Sperre und 2FA – die echte Fassung prüfen
--   tests/is_admin_sperre.sql und tests/admin_media_log.sql.
--
-- Nur in einer separaten leeren lokalen Datenbank ausführen. Niemals gegen Produktion.
--   psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/xchange_team.sql
-- Erwartete letzte Ausgabe: xchange team ok
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
create schema if not exists auth;
grant usage on schema public, auth to anon, authenticated, service_role;
-- Wie in Supabase: neue Tabellen und Funktionen bekommen zunächst alle Rechte
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, banned_until timestamptz);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  provider text not null, provider_id text not null, identity_data jsonb not null default '{}', created_at timestamptz default now());
create table public.profiles (id uuid primary key, is_admin boolean not null default false, banned boolean not null default false, banned_until timestamptz);
create function public.ban_active(p_banned boolean, p_until timestamptz) returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;
create table public.xchange_app_links (profile_id uuid primary key references public.profiles(id) on delete cascade,
  discord_id text not null unique check (discord_id ~ '^[0-9]{5,25}$'), updated_at timestamptz not null default now());
revoke all on public.xchange_app_links from public, anon, authenticated;
create table public.xchange_bot_keys (key_hash text primary key, label text not null default '', created_at timestamptz not null default now());
revoke all on public.xchange_bot_keys from public, anon, authenticated, service_role;
revoke all on public.profiles from anon, authenticated;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
insert into public.profiles (id, is_admin) values ('00000000-0000-0000-0000-000000000001', false), ('00000000-0000-0000-0000-000000000002', true);

\i supabase/migrations/20261202130000_xchange_team_bewerbungen.sql
\i supabase/migrations/20261202130000_xchange_team_bewerbungen.sql

create function public.test_check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'TEST FEHLGESCHLAGEN: %', msg; end if;
  raise notice 'OK: %', msg;
end $$;
-- Ruft die Funktion mit einer gültigen Bewerbung auf, in der einzelne Felder ersetzt sind. Ergebnis 'ok' oder die Fehlermeldung.
create function public.test_apply(p jsonb default '{}') returns text language plpgsql as $$
declare d jsonb := jsonb_build_object('role', 'creator', 'name', ' Lena ', 'email', ' Lena@Example.invalid ', 'discord', '@lena.builds',
  'age_group', '16-17', 'hours', '3-5', 'motivation', repeat('x', 80), 'role_answer', 'Ein Video.', 'experience', 'egal',
  'link', '', 'consent', true, 'lang', 'de', 'website', '') || p;
begin
  perform public.apply_for_xchange_team(d->>'role', d->>'name', d->>'email', d->>'discord', d->>'age_group', d->>'hours',
    d->>'motivation', d->>'role_answer', d->>'experience', d->>'link', (d->>'consent')::boolean, d->>'lang', d->>'website');
  return 'ok';
exception when others then return SQLERRM;
end $$;
grant execute on function public.test_check(boolean, text), public.test_apply(jsonb) to anon, authenticated;
create function public.test_count() returns bigint language sql security definer set search_path = '' as $$ select count(*) from public.xchange_team_applications $$;

-- ---------- a) anon reicht ein ----------
set role anon;
select public.test_check(public.test_apply() = 'ok', 'a1 anon reicht eine Bewerbung ein');
select public.test_check(public.test_apply('{"role":"design","email":"d@example.invalid","link":"behance.net/lena"}') = 'ok', 'a2 Design mit Link ohne Schema');
select public.test_check(public.test_apply('{"role":"mod_en","email":"m@example.invalid","age_group":"18-24","lang":"en"}') = 'ok', 'a3 Moderation ab 18');
reset role;
select public.test_check((select row(name, email, discord, experience, link, status, lang) = row('Lena', 'lena@example.invalid', 'lena.builds', '', '', 'neu', 'de')
  from public.xchange_team_applications where role = 'creator'), 'a4 Werte bereinigt, Erfahrungsfeld nur bei Moderation');
select public.test_check((select link = 'https://behance.net/lena' from public.xchange_team_applications where role = 'design'), 'a5 Link bekommt https://');
select public.test_check((select experience = 'egal' and lang = 'en' from public.xchange_team_applications where role = 'mod_en'), 'a6 Moderation behält das Erfahrungsfeld');

-- ---------- b) ungültige Angaben ----------
set role anon;
select public.test_check(public.test_apply(v.p::jsonb || '{"email":"b@example.invalid"}') = 'XCHANGE_TEAM_INVALID:' || v.feld, 'b ' || v.feld || ' ' || v.p)
from (values
  ('{"role":"admin"}', 'role'), ('{"name":"  "}', 'name'), ('{"name":"a\nb"}', 'name'),
  ('{"discord":"a"}', 'discord'), ('{"discord":"a b"}', 'discord'),
  ('{"age_group":"15"}', 'age_group'), ('{"role":"mod_de"}', 'age_group'), ('{"role":"mod_en"}', 'age_group'),
  ('{"hours":"40"}', 'hours'), ('{"motivation":"zu kurz"}', 'motivation'), ('{"role_answer":" "}', 'role_answer'),
  ('{"role":"design"}', 'link'), ('{"link":"javascript:alert(1)"}', 'link'), ('{"link":"ftp://example.invalid/x"}', 'link'),
  ('{"link":"https://ohnepunkt"}', 'link'), ('{"link":"https://xyntal.com@evil.example/x"}', 'link'), ('{"link":"xyntal.com@evil.example"}', 'link'),
  ('{"link":"https://user:pw@evil.example"}', 'link'), ('{"link":"https:///xyntal.com@evil.example"}', 'link'),
  ('{"link":"https://\\/xyntal.com@evil.example"}', 'link'), ('{"link":"https://\\\\xyntal.com@evil.example"}', 'link'),
  ('{"link":"/xyntal.com@evil.example"}', 'link'), ('{"link":"https:////evil.example"}', 'link'), ('{"name":"\u00a0\u200b\u3000"}', 'name'), ('{"discord":"\u00a0\u00a0\u00a0"}', 'discord'), ('{"discord":"a\u00a0b"}', 'discord'),
  ('{"role_answer":"\u2003\ufeff\u200b"}', 'role_answer'), ('{"link":"https://a.b/<script>"}', 'link'), ('{"consent":false}', 'consent'), ('{"consent":null}', 'consent')
) as v(p, feld);
select public.test_check(public.test_apply('{"email":"keine-adresse"}') = 'XCHANGE_TEAM_INVALID:email', 'b email');
select public.test_check(public.test_apply(jsonb_build_object('email', 'b@example.invalid', 'role', 'mod_de', 'age_group', '18-24', 'experience', repeat('x', 1001))) = 'XCHANGE_TEAM_INVALID:experience', 'b experience zu lang');
select public.test_check(public.test_apply(jsonb_build_object('email', 'b@example.invalid', 'motivation', repeat(U&'\00A0', 90))) = 'XCHANGE_TEAM_INVALID:motivation', 'g1 Motivation aus 90 geschützten Leerzeichen');
select public.test_check(public.test_apply(jsonb_build_object('email', 'b@example.invalid', 'motivation', 'a' || repeat(U&' \200B', 45) || 'b')) = 'XCHANGE_TEAM_INVALID:motivation', 'g2 Motivation: Leerraum-Folgen zählen als ein Zeichen');
select public.test_check(public.test_apply(jsonb_build_object('email', 'b@example.invalid', 'motivation', repeat('Wort ', 17), 'link', 'https://a.example/x?mail=a@b.de')) = 'ok', 'g3 Text mit einfachen Leerzeichen geht, @ hinter dem Host auch');
reset role;
delete from public.xchange_team_applications where email = 'b@example.invalid';
select public.test_check(public.test_count() = 3, 'b: keine Zeile aus ungültigen Angaben');

-- ---------- c) still ignoriert ----------
set role anon;
select public.test_check(public.test_apply('{"email":"LENA@example.invalid"}') = 'ok', 'c1 doppelte Bewerbung: kein Fehler');
select public.test_check(public.test_apply('{"email":"bot@example.invalid","website":"http://spam.invalid"}') = 'ok', 'c2 Honeypot: kein Fehler');
select public.test_check(public.test_apply('{"email":"bot@example.invalid","website":"x","role":"quatsch"}') = 'ok', 'c2b Honeypot verrät auch keine Prüfung');
reset role;
select public.test_check(public.test_count() = 3, 'c3 weder Doppelte noch Honeypot legen eine Zeile an');
set role anon;
select public.test_check(public.test_apply('{"role":"design","link":"a.de"}') = 'ok' and public.test_apply('{"role":"mod_de","age_group":"35+"}') = 'ok'
  and public.test_apply('{"role":"mod_en","age_group":"35+"}') = 'ok', 'c4 andere Rollen derselben Adresse gehen');
reset role;
select public.test_check((select count(*) = 4 from public.xchange_team_applications where email = 'lena@example.invalid'), 'c5 vier Rollen, vier Zeilen');
-- nach 24 Stunden wäre dieselbe Rolle wieder möglich, aber nicht, solange vier Bewerbungen in 24 Stunden liegen
update public.xchange_team_applications set created_at = now() - interval '25 hours' where email = 'lena@example.invalid' and role = 'creator';
set role anon;
select public.test_check(public.test_apply() = 'ok', 'c6 nach 24 Stunden wieder möglich');
reset role;
select public.test_check((select count(*) = 5 from public.xchange_team_applications where email = 'lena@example.invalid'), 'c7 Zeile angelegt');
update public.xchange_team_applications set created_at = now() - interval '25 hours' where email = 'lena@example.invalid' and role = 'design';
update public.xchange_team_applications set created_at = now() where email = 'lena@example.invalid' and role = 'creator';
set role anon;
select public.test_check(public.test_apply('{"role":"design","link":"a.de"}') = 'ok', 'c8 fünfte in 24 Stunden: kein Fehler');
reset role;
select public.test_check((select count(*) = 5 from public.xchange_team_applications where email = 'lena@example.invalid'), 'c9 aber keine Zeile (höchstens 4 je Adresse in 24 Stunden)');

-- ---------- d) globale Bremse ----------
update public.xchange_team_applications set created_at = now() - interval '11 minutes';
set role anon;
select public.test_check(bool_and(public.test_apply(jsonb_build_object('email', 'u' || n || '@example.invalid')) = 'ok'), 'd1 40 Bewerbungen derselben Domain in wenigen Minuten gehen (keine Domain-Stufe)') from generate_series(1, 40) n;
reset role;
select public.test_check(public.test_count() = 47, 'd2 alle 40 angelegt');
delete from public.xchange_team_applications where email ~ '^u(3[1-9]|40)@';
-- harte Obergrenze: 200 in 60 Minuten (37 von eben + 162 ältere = 199), dann für alle Schluss
insert into public.xchange_team_applications (role, name, email, discord, age_group, hours, motivation, role_answer, created_at)
select 'creator', 'Füller', 'f' || n || '@fueller.invalid', 'fueller', '18-24', '1-2', repeat('x', 80), 'x', now() - interval '30 minutes' from generate_series(1, 162) n;
set role anon;
select public.test_check(public.test_apply('{"email":"n200@neu1.invalid"}') = 'ok', 'd3 die 200. in einer Stunde geht noch');
select public.test_check(public.test_apply('{"email":"n201@neu2.invalid"}') = 'XCHANGE_TEAM_RATE', 'd4 ab 200 in 60 Minuten ist für alle Schluss');
reset role;
update public.xchange_team_applications set created_at = now() - interval '61 minutes' where email like '%@fueller.invalid';
set role anon;
select public.test_check(public.test_apply('{"email":"n201@neu2.invalid"}') = 'ok', 'd5 nach Ablauf der Stunde geht es wieder');
reset role;
delete from public.xchange_team_applications where email like '%@fueller.invalid' or email like '%@neu1.invalid' or email like '%@neu2.invalid';
update public.xchange_team_applications set created_at = now() - interval '11 minutes';

-- ---------- e) Rechte ----------
create function public.test_denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; end $$;
grant execute on function public.test_denied(text) to anon, authenticated;
set role anon;
select public.test_check(public.test_denied('select 1 from public.xchange_team_applications'), 'e1 anon liest nicht');
select public.test_check(public.test_denied($q$insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer) values ('creator','x','x@example.invalid','xx','18-24','1-2',repeat('x',80),'x')$q$), 'e2 anon fügt nicht direkt ein');
select public.test_check(public.test_denied($q$update public.xchange_team_applications set status = 'angenommen'$q$), 'e3 anon ändert nicht');
select public.test_check(public.test_denied('delete from public.xchange_team_applications'), 'e4 anon löscht nicht');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.test_check((select count(*) = 0 from public.xchange_team_applications), 'e5 Mitglied ohne Admin-Recht sieht nichts');
select public.test_check(public.test_denied($q$insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer) values ('creator','x','x@example.invalid','xx','18-24','1-2',repeat('x',80),'x')$q$), 'e6 Mitglied fügt nicht direkt ein');
with u as (update public.xchange_team_applications set status = 'angenommen' returning 1), d as (delete from public.xchange_team_applications returning 1)
select public.test_check((select count(*) from u) = 0 and (select count(*) from d) = 0, 'e7 Mitglied ändert und löscht nichts');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.test_check((select count(*) = 37 from public.xchange_team_applications), 'e8 Admin liest alle 37');
with u as (update public.xchange_team_applications set status = 'angenommen' where email = 'u1@example.invalid' returning status)
select public.test_check((select status = 'angenommen' from u), 'e9 Admin setzt den Status');
select public.test_check(public.test_denied($q$update public.xchange_team_applications set motivation = repeat('y', 80)$q$), 'e10 Admin ändert nur den Status, nicht den Text');
select public.test_check(public.test_denied($q$insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer) values ('creator','x','x@example.invalid','xx','18-24','1-2',repeat('x',80),'x')$q$), 'e11 auch Admin fügt nicht direkt ein');
with d as (delete from public.xchange_team_applications where email = 'u2@example.invalid' returning 1)
select public.test_check((select count(*) = 1 from d), 'e12 Admin löscht');
select set_config('request.jwt.claim.sub', '', false);
reset role;

-- ---------- f) Struktur ----------
select public.test_check((select relrowsecurity from pg_class where oid = 'public.xchange_team_applications'::regclass), 'f1 Zeilenschutz an');
select public.test_check((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where proname = 'apply_for_xchange_team'), 'f2 SECURITY DEFINER mit festem search_path');
select public.test_check((select has_function_privilege('anon', oid, 'execute') and has_function_privilege('authenticated', oid, 'execute')
  and not has_function_privilege('service_role', oid, 'execute') from pg_proc where proname = 'apply_for_xchange_team'), 'f3 EXECUTE nur anon und authenticated');
select public.test_check(not has_table_privilege('anon', 'public.xchange_team_applications', 'select,insert,update,delete')
  and not has_table_privilege('service_role', 'public.xchange_team_applications', 'select,insert,update,delete')
  and not has_table_privilege('authenticated', 'public.xchange_team_applications', 'insert'), 'f4 Tabellenrechte: anon und service_role nichts, authenticated kein insert');
select public.test_check((select count(*) = 3 and bool_and(roles = '{authenticated}') and bool_and(cmd <> 'INSERT') from pg_policies where tablename = 'xchange_team_applications'), 'f5 drei Regeln (lesen, bewerten, löschen), keine zum Einfügen');
-- Tabelle selbst: auch am Tabellen-Eigentümer vorbei keine Moderation unter 18 und kein Design ohne Link
do $$ begin
  begin insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer) values ('mod_de','x','x@example.invalid','xx','16-17','1-2',repeat('x',80),'x');
    raise exception 'TEST FEHLGESCHLAGEN: f6'; exception when check_violation then raise notice 'OK: f6 CHECK Moderation ab 18'; end;
  begin insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer) values ('design','x','x@example.invalid','xx','18-24','1-2',repeat('x',80),'x');
    raise exception 'TEST FEHLGESCHLAGEN: f7'; exception when check_violation then raise notice 'OK: f7 CHECK Design mit Link'; end;
  begin insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer,link) values ('creator','x','x@example.invalid','xx','18-24','1-2',repeat('x',80),'x','javascript:alert(1)');
    raise exception 'TEST FEHLGESCHLAGEN: f8'; exception when check_violation then raise notice 'OK: f8 CHECK Link nur http(s)'; end;
  begin insert into public.xchange_team_applications (role,name,email,discord,age_group,hours,motivation,role_answer,link) values ('creator','x','x@example.invalid','xx','18-24','1-2',repeat('x',80),'x','https://xyntal.com@evil.example/x');
    raise exception 'TEST FEHLGESCHLAGEN: f9'; exception when check_violation then raise notice 'OK: f9 CHECK Link ohne name@ vor dem Host'; end;
end $$;

-- ---------- h) nur noch über die Edge Function (20261202150000) ----------
\i supabase/migrations/20261202150000_xchange_team_nur_ueber_captcha.sql
\i supabase/migrations/20261202150000_xchange_team_nur_ueber_captcha.sql
select public.test_check((select not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
  and has_function_privilege('service_role', oid, 'execute') from pg_proc where proname = 'apply_for_xchange_team'), 'h1 EXECUTE nur noch service_role');
select public.test_check((select not has_function_privilege('public', oid, 'execute') from pg_proc where proname = 'apply_for_xchange_team'), 'h2 kein EXECUTE für public');
grant execute on function public.test_apply(jsonb) to service_role;
set role anon;
select public.test_check(public.test_denied($q$select public.apply_for_xchange_team('creator','Lena','h3@example.invalid','lena.builds','18-24','3-5',repeat('x',80),'Ein Video.','','',true,'de','')$q$), 'h3 anon ruft die Funktion nicht mehr direkt auf');
reset role;
set role authenticated;
select public.test_check(public.test_denied($q$select public.apply_for_xchange_team('creator','Lena','h4@example.invalid','lena.builds','18-24','3-5',repeat('x',80),'Ein Video.','','',true,'de','')$q$), 'h4 authenticated ruft die Funktion nicht mehr direkt auf');
reset role;
select public.test_check((select count(*) = 0 from public.xchange_team_applications where email in ('h3@example.invalid', 'h4@example.invalid')), 'h5 dabei ist keine Zeile entstanden');
set role service_role;
-- Unabhängig von der Mengenbremse aus d): Die Feldprüfung zeigt, dass der Aufruf in der Funktion ankommt
select public.test_check(public.test_apply('{"role":"admin"}') = 'XCHANGE_TEAM_INVALID:role', 'h6 service_role erreicht die Funktion (Feldprüfung greift)');
select public.test_check(public.test_apply('{"website":"x"}') = 'ok', 'h7 service_role: Honeypot weiter still ignoriert');
reset role;
select public.test_check(not has_table_privilege('service_role', 'public.xchange_team_applications', 'select,insert,update,delete'), 'h8 service_role weiter ohne Tabellenrecht');
-- ---------- i) Konto und Discord (20261206130000) ----------
\i supabase/migrations/20261206130000_xchange_team_discord.sql
\i supabase/migrations/20261206130000_xchange_team_discord.sql
select public.test_check((select count(*) = 1 from pg_proc where proname = 'apply_for_xchange_team'), 'i1 genau eine Fassung von apply_for_xchange_team');
select public.test_check(to_regprocedure('public.apply_for_xchange_team(text, text, text, text, text, text, text, text, text, text, boolean, text, text)') is null, 'i2 alte Signatur gelöscht');
select public.test_check((select prosecdef and proconfig @> array['search_path=""']
  and has_function_privilege('service_role', oid, 'execute') and not has_function_privilege('anon', oid, 'execute')
  and not has_function_privilege('authenticated', oid, 'execute') and not has_function_privilege('public', oid, 'execute')
  from pg_proc where oid = 'public.apply_for_xchange_team(uuid, text, text, text, text, text, text, text, text, boolean, text, text)'::regprocedure),
  'i3 neue Signatur: SECURITY DEFINER, fester search_path, EXECUTE nur service_role');
select public.test_check((select count(*) = 8 from information_schema.columns where table_schema = 'public' and table_name = 'xchange_team_applications'
  and column_name in ('user_id', 'discord_id', 'discord_name', 'decided_at', 'notified_status', 'notified_at', 'notify_result', 'notify_attempts')), 'i4 neue Spalten da');
select public.test_check((select count(*) > 0 and bool_and(discord_id is null and user_id is null and decided_at is null) from public.xchange_team_applications), 'i5 Altbestand bleibt (ohne discord_id)');
select public.test_check(not has_table_privilege('anon', 'public.xchange_team_applications', 'select,insert,update,delete')
  and not has_table_privilege('service_role', 'public.xchange_team_applications', 'select,insert,update,delete')
  and not has_column_privilege('authenticated', 'public.xchange_team_applications', 'notified_status', 'update')
  and not has_column_privilege('authenticated', 'public.xchange_team_applications', 'decided_at', 'update')
  and has_column_privilege('authenticated', 'public.xchange_team_applications', 'status', 'update'), 'i6 Rechte: authenticated ändert nur status');
do $$ begin
  begin insert into public.xchange_team_applications (role,name,email,age_group,hours,motivation,role_answer) values ('creator','x','x@example.invalid','18-24','1-2',repeat('x',80),'x');
    raise exception 'TEST FEHLGESCHLAGEN: i7'; exception when check_violation then raise notice 'OK: i7 CHECK ohne discord und discord_id'; end;
  begin insert into public.xchange_team_applications (role,name,email,discord_id,age_group,hours,motivation,role_answer) values ('creator','x','x@example.invalid','123abc','18-24','1-2',repeat('x',80),'x');
    raise exception 'TEST FEHLGESCHLAGEN: i8'; exception when check_violation then raise notice 'OK: i8 CHECK Format discord_id'; end;
end $$;

-- Konten: U1 verknüpft und bestätigt, U2 ohne Discord, U3 E-Mail unbestätigt, U4 im Profil gesperrt,
-- U5 im Auth-Server gesperrt, U6 befristete Sperre abgelaufen, U7 ohne E-Mail (nur Telefon)
insert into auth.users (id, email, email_confirmed_at, banned_until) values
  ('10000000-0000-0000-0000-000000000001', 'Lena@Example.invalid', now(), null),
  ('10000000-0000-0000-0000-000000000002', 'ohne@example.invalid', now(), null),
  ('10000000-0000-0000-0000-000000000003', 'offen@example.invalid', null, null),
  ('10000000-0000-0000-0000-000000000004', 'gesperrt@example.invalid', now(), null),
  ('10000000-0000-0000-0000-000000000005', 'authsperre@example.invalid', now(), now() + interval '1 day'),
  ('10000000-0000-0000-0000-000000000006', 'frei@example.invalid', now(), now() - interval '1 day'),
  ('10000000-0000-0000-0000-000000000007', null, null, null);
insert into public.profiles (id, banned, banned_until) values
  ('10000000-0000-0000-0000-000000000001', false, null), ('10000000-0000-0000-0000-000000000004', true, null),
  ('10000000-0000-0000-0000-000000000006', true, now() - interval '1 hour');
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('10000000-0000-0000-0000-000000000001', 'email', '10000000-0000-0000-0000-000000000001', '{}'),
  ('10000000-0000-0000-0000-000000000001', 'discord', '123456789012345678', '{"full_name":"lena.builds","name":"lena.builds#0","custom_claims":{"global_name":"Lena\u0007 B."}}'),
  ('10000000-0000-0000-0000-000000000003', 'discord', '123456789012345673', '{"full_name":"offen"}'),
  ('10000000-0000-0000-0000-000000000004', 'discord', '123456789012345674', '{"full_name":"gesperrt"}'),
  ('10000000-0000-0000-0000-000000000005', 'discord', '123456789012345675', '{"full_name":"authsperre"}'),
  ('10000000-0000-0000-0000-000000000006', 'discord', '123456789012345676', jsonb_build_object('global_name', repeat('N', 70))),
  ('10000000-0000-0000-0000-000000000007', 'discord', '123456789012345677', '{"full_name":"telefon"}');

-- Neue Fassung aufrufen: gültige Bewerbung, einzelne Felder ersetzt. Ergebnis 'ok' oder die Fehlermeldung.
create function public.test_apply2(p_user uuid, p jsonb default '{}') returns text language plpgsql as $$
declare d jsonb := jsonb_build_object('role', 'creator', 'name', ' Lena ', 'age_group', '16-17', 'hours', '3-5',
  'motivation', repeat('x', 80), 'role_answer', 'Ein Video.', 'experience', 'egal', 'link', '', 'consent', true, 'lang', 'de', 'website', '') || p;
begin
  perform public.apply_for_xchange_team(p_user, d->>'role', d->>'name', d->>'age_group', d->>'hours',
    d->>'motivation', d->>'role_answer', d->>'experience', d->>'link', (d->>'consent')::boolean, d->>'lang', d->>'website');
  return 'ok';
exception when others then return SQLERRM;
end $$;
grant execute on function public.test_apply2(uuid, jsonb) to anon, authenticated, service_role;

-- ---------- j) neue Fassung ----------
delete from public.xchange_team_applications;
set role anon;
select public.test_check(public.test_denied($q$select public.apply_for_xchange_team('10000000-0000-0000-0000-000000000001','creator','Lena','18-24','3-5',repeat('x',80),'x','','',true,'de','')$q$), 'j0 anon ruft die neue Fassung nicht auf');
reset role;
set role service_role;
select public.test_check(public.test_apply2(null) = 'XCHANGE_TEAM_LOGIN', 'j1 ohne Konto: XCHANGE_TEAM_LOGIN');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-0000000000ff') = 'XCHANGE_TEAM_LOGIN', 'j2 unbekanntes Konto: XCHANGE_TEAM_LOGIN');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000002') = 'XCHANGE_TEAM_NO_DISCORD', 'j3 ohne Discord: XCHANGE_TEAM_NO_DISCORD');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000003') = 'XCHANGE_TEAM_EMAIL_UNCONFIRMED', 'j4 E-Mail unbestätigt');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000007') = 'XCHANGE_TEAM_EMAIL_UNCONFIRMED', 'j5 Konto ohne E-Mail');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000004') = 'XCHANGE_TEAM_INVALID:account', 'j6 im Profil gesperrt');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000005') = 'XCHANGE_TEAM_INVALID:account', 'j7 im Auth-Server gesperrt');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000002', '{"website":"x"}') = 'ok', 'j8 Honeypot: still, auch ohne Discord');
-- Feldprüfungen wie bisher
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001', v.p::jsonb) = 'XCHANGE_TEAM_INVALID:' || v.feld, 'j9 ' || v.feld || ' ' || v.p)
from (values ('{"role":"admin"}', 'role'), ('{"name":" ​"}', 'name'), ('{"role":"mod_de"}', 'age_group'), ('{"hours":"9"}', 'hours'),
  ('{"motivation":"zu kurz"}', 'motivation'), ('{"role_answer":" "}', 'role_answer'), ('{"role":"design"}', 'link'),
  ('{"link":"https://xyntal.com@evil.example"}', 'link'), ('{"link":"javascript:alert(1)"}', 'link'), ('{"consent":false}', 'consent')) as v(p, feld);
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001') = 'ok', 'j10 verknüpftes Konto bewirbt sich');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000006', '{"role":"design","link":"a.de"}') = 'ok', 'j11 abgelaufene Sperre hindert nicht');
reset role;
select public.test_check((select row(user_id, email, discord, discord_id, discord_name, name, experience, status, notify_attempts)
  is not distinct from row('10000000-0000-0000-0000-000000000001'::uuid, 'lena@example.invalid', null::text, '123456789012345678', 'Lena B.', 'Lena', '', 'neu', 0)
  from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000001'), 'j12 E-Mail, Discord-Kennung und -Name aus dem Konto (Steuerzeichen weg)');
select public.test_check((select discord_name = repeat('N', 64) from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000006'), 'j13 Discord-Name auf 64 Zeichen gekürzt');
select public.test_check(public.test_count() = 2, 'j14 nur zwei Zeilen');
-- Mengenbremse bleibt
insert into public.xchange_team_applications (role, name, email, discord, age_group, hours, motivation, role_answer, created_at)
select 'creator', 'Füller', 'f' || n || '@fueller.invalid', 'fueller', '18-24', '1-2', repeat('x', 80), 'x', now() - interval '30 minutes' from generate_series(1, 198) n;
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001', '{"role":"design","link":"a.de"}') = 'XCHANGE_TEAM_RATE', 'j15 ab 200 in 60 Minuten Schluss');
reset role;
delete from public.xchange_team_applications where email like '%@fueller.invalid';

-- ---------- k) je Konto ----------
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001', '{"name":"Anders"}') = 'ok', 'k1 gleiche Rolle: kein Fehler');
reset role;
select public.test_check((select count(*) = 1 from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000001'), 'k2 aber keine zweite Zeile');
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001', '{"role":"design","link":"a.de"}') = 'ok'
  and public.test_apply2('10000000-0000-0000-0000-000000000001', '{"role":"mod_de","age_group":"18-24"}') = 'ok'
  and public.test_apply2('10000000-0000-0000-0000-000000000001', '{"role":"mod_en","age_group":"18-24"}') = 'ok', 'k3 andere Rollen gehen');
reset role;
select public.test_check((select count(*) = 4 from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000001'), 'k4 vier Zeilen');
update public.xchange_team_applications set created_at = now() - interval '25 hours' where user_id = '10000000-0000-0000-0000-000000000001' and role = 'creator';
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001') = 'ok', 'k5 nach 24 Stunden dieselbe Rolle wieder');
reset role;
select public.test_check((select count(*) = 5 from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000001'), 'k6 Zeile angelegt');
update public.xchange_team_applications set created_at = now() - interval '25 hours' where user_id = '10000000-0000-0000-0000-000000000001' and role = 'design';
update public.xchange_team_applications set created_at = now() where user_id = '10000000-0000-0000-0000-000000000001' and role = 'creator';
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000001', '{"role":"design","link":"a.de"}') = 'ok', 'k7 fünfte in 24 Stunden: kein Fehler');
reset role;
select public.test_check((select count(*) = 5 from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000001'), 'k8 aber keine Zeile (höchstens 4 je Konto)');
-- Die Grenze gilt je Konto, nicht je Adresse: anderes Konto geht
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000006') = 'ok', 'k9 anderes Konto unabhängig');
reset role;

-- ---------- l) Trigger ----------
create function public.test_row(p_id bigint) returns public.xchange_team_applications language sql security definer set search_path = '' as $$
  select * from public.xchange_team_applications where id = p_id $$;
create temporary table t_ids as select min(id) filter (where role = 'mod_de') as a, min(id) filter (where role = 'mod_en') as b
  from public.xchange_team_applications where user_id = '10000000-0000-0000-0000-000000000001';
grant select on t_ids to authenticated;
update public.xchange_team_applications set notify_attempts = 3, notify_result = 'not_member' where id = (select a from t_ids);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
update public.xchange_team_applications set status = 'angenommen' where id = (select a from t_ids);
select set_config('request.jwt.claim.sub', '', false);
reset role;
select public.test_check((select decided_at > now() - interval '1 minute' and notify_attempts = 0 from public.test_row((select a from t_ids))), 'l1 Admin nimmt an: decided_at gesetzt, Versuche auf 0');
update public.xchange_team_applications set decided_at = now() - interval '2 days', notify_attempts = 2 where id = (select a from t_ids);
update public.xchange_team_applications set status = 'angenommen' where id = (select a from t_ids);
select public.test_check((select decided_at < now() - interval '1 day' and notify_attempts = 2 from public.test_row((select a from t_ids))), 'l2 gleicher Status noch einmal: nichts ändert sich');
update public.xchange_team_applications set status = 'neu' where id = (select a from t_ids);
select public.test_check((select decided_at < now() - interval '1 day' from public.test_row((select a from t_ids))), 'l3 zurück auf neu: decided_at bleibt');
update public.xchange_team_applications set status = 'abgelehnt' where id = (select a from t_ids);
select public.test_check((select decided_at > now() - interval '1 minute' and notify_attempts = 0 from public.test_row((select a from t_ids))), 'l4 Admin lehnt ab: decided_at neu, Versuche auf 0');

-- ---------- n) Desktop-App-Verknüpfung und my_xchange_discord ----------
create function public.test_sqlstate(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return SQLSTATE; end $$;
grant execute on function public.test_sqlstate(text) to anon, authenticated;
-- U8: nur in der App verknüpft. U9: App-Kennung gehört auf der Website U1 (zählt nicht). U1 hat zusätzlich eine
-- App-Verknüpfung: die Website-Kennung gilt.
insert into auth.users (id, email, email_confirmed_at) values
  ('10000000-0000-0000-0000-000000000008', 'app@example.invalid', now()),
  ('10000000-0000-0000-0000-000000000009', 'fremd@example.invalid', now());
insert into public.profiles (id) values ('10000000-0000-0000-0000-000000000008'), ('10000000-0000-0000-0000-000000000009');
insert into public.xchange_app_links (profile_id, discord_id) values
  ('10000000-0000-0000-0000-000000000008', '223456789012345678'),
  ('10000000-0000-0000-0000-000000000009', '123456789012345678'),
  ('10000000-0000-0000-0000-000000000001', '323456789012345678');
set role service_role;
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000008', '{"role":"design","link":"a.de"}') = 'ok', 'n1 App-Verknüpfung zählt');
select public.test_check(public.test_apply2('10000000-0000-0000-0000-000000000009') = 'XCHANGE_TEAM_NO_DISCORD', 'n2 App-Kennung, die auf der Website einem anderen Konto gehört, zählt nicht');
reset role;
select public.test_check((select discord_id = '223456789012345678' and discord_name is null from public.xchange_team_applications
  where user_id = '10000000-0000-0000-0000-000000000008'), 'n3 Kennung aus der App, ohne Namen');
select public.test_check((select bool_and(discord_id = '123456789012345678') from public.xchange_team_applications
  where user_id = '10000000-0000-0000-0000-000000000001'), 'n4 Website vor App');
select public.test_check((select not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('public', oid, 'execute')
  and not has_function_privilege('service_role', oid, 'execute') and has_function_privilege('authenticated', oid, 'execute')
  and prosecdef and proconfig @> array['search_path=""'] from pg_proc where proname = 'my_xchange_discord'), 'n5 my_xchange_discord: nur authenticated, SECURITY DEFINER');
select public.test_check((select not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')
  and not has_function_privilege('service_role', oid, 'execute') and not has_function_privilege('public', oid, 'execute')
  from pg_proc where proname = 'xchange_discord_of'), 'n6 xchange_discord_of: intern, kein EXECUTE');
set role anon;
select public.test_check(public.test_denied('select * from public.my_xchange_discord()'), 'n8 anon: kein EXECUTE');
select public.test_check(public.test_denied($q$select * from public.xchange_discord_of('10000000-0000-0000-0000-000000000001')$q$), 'n9 anon: xchange_discord_of gesperrt');
reset role;
set role authenticated;
select public.test_check(public.test_denied($q$select * from public.xchange_discord_of('10000000-0000-0000-0000-000000000001')$q$), 'n10 authenticated: xchange_discord_of gesperrt');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', false);
select public.test_check((select row(linked, discord_name) = row(true, 'Lena B.') from public.my_xchange_discord()), 'n11 eigenes Konto (Website): verknüpft mit Name');
select public.test_check((select count(*) = 1 from public.my_xchange_discord()), 'n12 genau eine Zeile, nur das eigene Konto');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000008', false);
select public.test_check((select linked and discord_name is null from public.my_xchange_discord()), 'n13 nur App: verknüpft, ohne Namen');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', false);
select public.test_check((select not linked and discord_name is null from public.my_xchange_discord()), 'n14 ohne Discord: nicht verknüpft');
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000009', false);
select public.test_check((select not linked from public.my_xchange_discord()), 'n15 fremde Website-Kennung über die App: nicht verknüpft');
select set_config('request.jwt.claim.sub', '', false);
select public.test_check(public.test_sqlstate('select * from public.my_xchange_discord()') = '42501', 'n16 ohne Anmeldung: 42501');
reset role;
select public.test_check((select array_agg(p.parameter_name::text order by p.ordinal_position) = array['linked', 'discord_name']
  from information_schema.routines r join information_schema.parameters p on p.specific_name = r.specific_name
  where r.routine_name = 'my_xchange_discord' and p.parameter_mode = 'OUT'), 'n17 Rückgabe nur linked und discord_name (keine Kennung)');

-- ---------- m) Bot-Abfragen ----------
insert into public.xchange_bot_keys (key_hash, label) values (encode(sha256(convert_to('bot-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test');
set role anon;
select public.test_check(public.test_sqlstate($q$select * from public.xchange_team_notices(null)$q$) = '42501', 'm1 notices ohne Schlüssel: 42501');
select public.test_check(public.test_sqlstate($q$select * from public.xchange_team_notices('kurz')$q$) = '42501', 'm2 notices mit kurzem Schlüssel: 42501');
select public.test_check(public.test_sqlstate($q$select * from public.xchange_team_notices('falscher-schluessel-mit-mindestens-32-zeichen')$q$) = '42501', 'm3 notices mit falschem Schlüssel: 42501');
select public.test_check(public.test_sqlstate($q$select public.xchange_team_notice_done('falscher-schluessel-mit-mindestens-32-zeichen', 1, 'angenommen', 'ok', true)$q$) = '42501', 'm4 done mit falschem Schlüssel: 42501');
reset role;
-- Testzeilen: alles andere aus dem Weg
delete from public.xchange_team_applications;
insert into public.xchange_team_applications (id, role, name, email, discord, discord_id, age_group, hours, motivation, role_answer, lang, status, decided_at, notified_status, user_id)
overriding system value values
  (101, 'creator', 'A', 'a@x.invalid', null, '100000000000000001', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '2 hours', null, '10000000-0000-0000-0000-000000000001'),
  (102, 'mod_en',  'B', 'b@x.invalid', null, '100000000000000002', '18-24', '1-2', repeat('x', 80), 'x', 'en', 'abgelehnt',  now() - interval '3 hours', null, '10000000-0000-0000-0000-000000000001'),
  (103, 'creator', 'C', 'c@x.invalid', null, '100000000000000003', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'neu',        null, null, '10000000-0000-0000-0000-000000000001'),
  (104, 'creator', 'D', 'd@x.invalid', null, '100000000000000004', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '1 hour', 'angenommen', '10000000-0000-0000-0000-000000000001'),
  (105, 'creator', 'E', 'e@x.invalid', null, '100000000000000005', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '15 days', null, '10000000-0000-0000-0000-000000000001'),
  (106, 'creator', 'F', 'f@x.invalid', 'altname', null,           '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '1 hour', null, null),
  (107, 'creator', 'G', 'g@x.invalid', null, '100000000000000007', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '30 minutes', 'abgelehnt', '10000000-0000-0000-0000-000000000001'),
  -- Konto gelöscht (user_id leer), im Profil gesperrt (U4), im Auth-Server gesperrt (U5): angenommen → nicht liefern
  (108, 'creator', 'H', 'h@x.invalid', null, '100000000000000008', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '20 minutes', null, null),
  (109, 'creator', 'I', 'i@x.invalid', null, '100000000000000009', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '20 minutes', null, '10000000-0000-0000-0000-000000000004'),
  (110, 'creator', 'J', 'j@x.invalid', null, '100000000000000010', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '20 minutes', null, '10000000-0000-0000-0000-000000000005'),
  -- abgelehnt bei gelöschtem Konto: weiter liefern (Nachricht, Entzug einer vom Bot vergebenen Rolle)
  (111, 'creator', 'K', 'k@x.invalid', null, '100000000000000011', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'abgelehnt',  now() - interval '4 hours', null, null),
  -- befristete Sperre abgelaufen (U6): wieder liefern
  (112, 'creator', 'L', 'l@x.invalid', null, '100000000000000012', '18-24', '1-2', repeat('x', 80), 'x', 'de', 'angenommen', now() - interval '10 minutes', null, '10000000-0000-0000-0000-000000000006');
update public.xchange_team_applications set notify_attempts = 2 where id = 101;
set role anon;
select public.test_check((select array_agg(id order by ord) = array[111, 102, 101, 107, 112]::bigint[]
  from (select n.id, row_number() over () as ord from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') n) x),
  'm5 notices: nur offene Entscheidungen mit discord_id, jünger als 14 Tage, älteste zuerst; angenommen nur bei bestehendem, nicht gesperrtem Konto, abgelehnt immer');
select public.test_check((select row(n.discord_id, n.role, n.status, n.lang, n.attempts) = row('100000000000000002', 'mod_en', 'abgelehnt', 'en', 0)
  from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') n where n.id = 102), 'm6 notices liefert Kennung, Rolle, Status, Sprache, Versuche');
select public.test_check((select attempts = 2 from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') n where n.id = 101), 'm7 attempts = notify_attempts');
reset role;
-- Nach der Annahme gesperrt: angenommene Zeile fällt raus, abgelehnte desselben Kontos bleibt; nach Entsperren wieder da
update public.profiles set banned = true where id = '10000000-0000-0000-0000-000000000001';
set role anon;
select public.test_check((select not bool_or(id = 101) and bool_or(id = 102) from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen')), 'm7b gesperrt: keine Rolle mehr, Ablehnung weiter');
reset role;
update public.profiles set banned = false where id = '10000000-0000-0000-0000-000000000001';
set role anon;
select public.test_check(exists (select 1 from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') where id = 101), 'm7c entsperrt: wieder offen');
-- done = false: Versuch zählen, Ergebnis merken, taucht weiter auf
select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 101, 'angenommen', 'not_member', false);
reset role;
select public.test_check((select notify_attempts = 3 and notify_result = 'not_member' and notified_status is null from public.test_row(101)), 'm8 done=false: Versuche +1, Ergebnis gemerkt');
set role anon;
select public.test_check(exists (select 1 from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') where id = 101), 'm9 done=false: Zeile bleibt offen');
select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 101, 'angenommen', 'member_failed', false);
-- done = true: zugestellt
select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 101, 'angenommen', 'dm_closed', true);
reset role;
select public.test_check((select notified_status = 'angenommen' and notified_at > now() - interval '1 minute' and notify_result = 'dm_closed' and notify_attempts = 4
  from public.test_row(101)), 'm10 done=true: notified_status, notified_at, Ergebnis gesetzt (member_failed zählte mit)');
set role anon;
select public.test_check(not exists (select 1 from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') where id = 101), 'm11 done=true: Zeile nicht mehr offen');
-- umentschieden: Bot meldet den alten Status → nichts
select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 102, 'angenommen', 'ok', true);
select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 102, 'angenommen', 'role_failed', false);
reset role;
select public.test_check((select notified_status is null and notified_at is null and notify_result is null and notify_attempts = 0 from public.test_row(102)), 'm12 umentschieden: done für alten Status ändert nichts');
-- Admin entscheidet nach Zustellung um: taucht wieder auf, Versuche wieder 0
update public.xchange_team_applications set status = 'abgelehnt' where id = 101;
set role anon;
select public.test_check((select attempts = 0 and status = 'abgelehnt' from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen') where id = 101), 'm13 nach Umentscheidung wieder offen, Versuche 0');
-- ungültige Angaben
select public.test_check(public.test_sqlstate($q$select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 102, 'neu', 'ok', true)$q$) = '22023', 'm14 Status neu: 22023');
select public.test_check(public.test_sqlstate($q$select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 102, 'abgelehnt', 'Nicht OK!', true)$q$) = '22023', 'm15 Ergebnis außerhalb [a-z_]: 22023');
select public.test_check(public.test_sqlstate($q$select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 102, 'abgelehnt', repeat('a', 41), true)$q$) = '22023', 'm16 Ergebnis zu lang: 22023');
select public.test_check(public.test_sqlstate($q$select public.xchange_team_notice_done('bot-schluessel-mit-mindestens-32-zeichen', 102, 'abgelehnt', 'ok', null)$q$) = '22023', 'm17 done null: 22023');
select public.test_check(public.test_denied('select 1 from public.xchange_team_applications'), 'm18 anon liest die Tabelle weiter nicht');
reset role;
-- höchstens 50
insert into public.xchange_team_applications (role, name, email, discord_id, age_group, hours, motivation, role_answer, status, decided_at)
select 'creator', 'V', 'v' || n || '@x.invalid', (200000000000000000 + n)::text, '18-24', '1-2', repeat('x', 80), 'x', 'angenommen', now() - n * interval '1 minute'
  from generate_series(1, 60) n;
update public.xchange_team_applications set user_id = '10000000-0000-0000-0000-000000000001' where email like 'v%@x.invalid';
set role anon;
select public.test_check((select count(*) = 50 from public.xchange_team_notices('bot-schluessel-mit-mindestens-32-zeichen')), 'm19 höchstens 50 Zeilen');
reset role;
select public.test_check((select bool_and(has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')
  and not has_function_privilege('public', p.oid, 'execute') and p.prosecdef and p.proconfig @> array['search_path=""'])
  from pg_proc p where p.proname in ('xchange_team_notices', 'xchange_team_notice_done')), 'm20 Bot-Abfragen: SECURITY DEFINER, EXECUTE anon/authenticated');

-- ---------- o) 20261209140000_xchange_team_service_role_lesen.sql (zweimal) ----------
-- Vorher: service_role liest nichts (Stand nach 20261206130000); Rechte von anon/authenticated festhalten
select public.test_check(not has_any_column_privilege('service_role', 'public.xchange_team_applications', 'select'), 'o1 vorher: service_role liest nichts');
create temp table rechte_vorher as
  select r.rolname, a.attname, has_column_privilege(r.rolname, a.attrelid, a.attnum, 'select') as s,
         has_column_privilege(r.rolname, a.attrelid, a.attnum, 'update') as u
    from pg_attribute a cross join (values ('anon'), ('authenticated')) r(rolname)
   where a.attrelid = 'public.xchange_team_applications'::regclass and a.attnum > 0 and not a.attisdropped;
\i supabase/migrations/20261209140000_xchange_team_service_role_lesen.sql
\i supabase/migrations/20261209140000_xchange_team_service_role_lesen.sql
select public.test_check(not exists (
  select 1 from rechte_vorher v join pg_attribute a on a.attrelid = 'public.xchange_team_applications'::regclass and a.attname = v.attname
   where has_column_privilege(v.rolname, a.attrelid, a.attnum, 'select') <> v.s or has_column_privilege(v.rolname, a.attrelid, a.attnum, 'update') <> v.u),
  'o2 anon/authenticated unverändert');
-- Wie in Supabase umgeht service_role den Zeilenschutz
alter role service_role bypassrls;
set role service_role;
select public.test_check((select count(*) > 0 from public.xchange_team_applications where role = 'creator' and status = 'angenommen'), 'o3 service_role liest user_id/role/status (Abfrage des Syncs)');
select public.test_check((select count(*) > 0 from public.xchange_team_applications where role = 'creator' and status = 'angenommen' and user_id = '10000000-0000-0000-0000-000000000001'), 'o4 user_id lesbar und filterbar');
select public.test_check(public.test_denied('select email from public.xchange_team_applications'), 'o5 service_role liest email nicht');
select public.test_check(public.test_denied('select name from public.xchange_team_applications'), 'o6 service_role liest name nicht');
select public.test_check(public.test_denied('select discord_id from public.xchange_team_applications'), 'o7 service_role liest discord_id nicht');
select public.test_check(public.test_denied('select age_group from public.xchange_team_applications'), 'o8 service_role liest age_group nicht');
select public.test_check(public.test_denied('select * from public.xchange_team_applications'), 'o9 service_role: select * scheitert');
select public.test_check(public.test_denied($q$update public.xchange_team_applications set status = 'neu'$q$), 'o10 service_role ändert nichts');
reset role;
alter role service_role nobypassrls;
set role anon;
select public.test_check(public.test_denied('select user_id from public.xchange_team_applications'), 'o11 anon liest weiter nichts');
reset role;
select 'xchange team ok' as ergebnis;
