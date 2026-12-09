-- Profilseite mit Wirkung (Migration 20270113120000_seite_wirkung.sql): neue Abschnitte venture, proof, updates, ask,
-- Funnel-Ziele in der Statistik und die Update-Mail an die Warteliste.
-- Aufbau: tests/baukasten_karte.sql legt Stubs, Konten und alle Baukasten-Migrationen an; danach Statistik und Warteliste.
-- Nur in einer separaten leeren lokalen Datenbank ausführen: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/seite_wirkung.sql
-- Start aus dem Projektordner (psql liest die Migrationen relativ dazu).
\set ON_ERROR_STOP on
\i tests/baukasten_karte.sql

\i supabase/migrations/20261227120000_links_zeitplan_statistik.sql
\i supabase/migrations/20261229120000_seite_warteliste_domain.sql
-- Zweimal: darf mehrfach laufen
\i supabase/migrations/20270113120000_seite_wirkung.sql
\i supabase/migrations/20270113120000_seite_wirkung.sql

-- ---------- Neue Abschnitte ----------
select set_config('request.jwt.claim.role', 'service_role', false);
select public.service_member_save_page('00000000-0000-0000-0000-000000000002', $j${"v":2,"theme":{"preset":"xyntal"},"sections":[
  {"id":"vorh0001","type":"venture","variant":"cards","props":{"title":"Mein Vorhaben","text":"Wir bauen Kassenbuch.","apply":true}},
  {"id":"bele0001","type":"proof","variant":"line","props":{"title":"Belegt","reviews":true,"projects":false}},
  {"id":"upda0001","type":"updates","props":{"title":"Fortschritt","mail":true}},
  {"id":"frag0001","type":"ask","variant":"row","props":{"title":"Worum geht es?","join":true,"hire":false,"invest":true,"feedback":true,"coffee":false}}]}$j$::jsonb);
-- Höchstens einer je Typ
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"vorh0001","type":"venture","props":{}},{"id":"vorh0002","type":"venture","props":{}}]}')$$, '22023', 'invalid section');
-- Unbekannte Felder, falsche Typen und Varianten
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"vorh0001","type":"venture","props":{"roles":[]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"upda0001","type":"updates","props":{"mail":"ja"}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"frag0001","type":"ask","variant":"grid","props":{}}]}')$$, '22023', 'invalid section');

-- ---------- Update-Mail ----------
insert into public.card_waitlist(owner, email, confirmed_at) values
  ('00000000-0000-0000-0000-000000000002', 'a@x.de', now()),
  ('00000000-0000-0000-0000-000000000002', 'b@x.de', null);
do $$ declare v jsonb; begin
  v := public.service_card_update_mail('00000000-0000-0000-0000-000000000002');
  if v is null or jsonb_array_length(v->'recipients') <> 1 or v->'recipients'->0->>'email' <> 'a@x.de' or v->>'handle' <> 'frei' then
    raise exception 'update mail: nur bestätigte Einträge erwartet, erhalten %', v;
  end if;
  -- Gedrosselt: innerhalb von 20 Stunden keine zweite Mail
  if public.service_card_update_mail('00000000-0000-0000-0000-000000000002') is not null then
    raise exception 'update mail: zweite Mail nicht gedrosselt';
  end if;
  -- Ohne eingeschaltete Mail im Abschnitt: nichts
  if public.service_card_update_mail('00000000-0000-0000-0000-000000000001') is not null then
    raise exception 'update mail: ohne Abschnitt updates darf nichts kommen';
  end if;
end $$;
select set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
select xtest.expect_fail($$select public.service_card_update_mail('00000000-0000-0000-0000-000000000002')$$, '42501', 'permission denied');
reset role;

-- ---------- Funnel ----------
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select public.track_card_goal('frei', 'request');
select public.track_card_goal('frei', 'apply');
select public.track_card_goal('frei', 'apply');
select public.track_card_goal('frei', 'quatsch');
reset role;
do $$ declare v jsonb; begin
  v := public.card_stats_for('00000000-0000-0000-0000-000000000002', 7, false)->'funnel';
  if (v->>'requests')::int <> 1 or (v->>'applies')::int <> 2 or (v->>'waitlist')::int <> 1 then
    raise exception 'funnel falsch: %', v;
  end if;
end $$;
-- Der eigene Besuch zählt nicht
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select public.track_card_goal('frei', 'request');
do $$ begin
  if (public.card_stats_for('00000000-0000-0000-0000-000000000002', 7, false)->'funnel'->>'requests')::int <> 1 then
    raise exception 'eigener Besuch wurde gezählt';
  end if;
end $$;
select set_config('request.jwt.claim.sub', '', false);

select 'seite_wirkung: alle Tests bestanden' as ergebnis;
