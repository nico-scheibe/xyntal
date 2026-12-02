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
--
-- NACHGEBILDET (vereinfacht): auth.uid(), public.profiles, public.is_admin() ohne Sperre und 2FA – die echte
--   Fassung prüfen tests/is_admin_sperre.sql und tests/admin_media_log.sql.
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
create table public.profiles (id uuid primary key, is_admin boolean not null default false);
revoke all on public.profiles from anon, authenticated;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
insert into public.profiles values ('00000000-0000-0000-0000-000000000001', false), ('00000000-0000-0000-0000-000000000002', true);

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
select 'xchange team ok' as ergebnis;
