-- Zweisprachige Profilseite (Migration 20270115120000_seite_zweisprachig.sql): en an Abschnitten und an der Seite.
-- Aufbau: tests/baukasten_karte.sql (Stubs, Konten, Baukasten-Migrationen), dann die Migration zweimal.
-- Nur in einer separaten leeren lokalen Datenbank ausführen: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/seite_zweisprachig.sql
-- Start aus dem Projektordner (psql liest die Migrationen relativ dazu).
\set ON_ERROR_STOP on
\i tests/baukasten_karte.sql

\i supabase/migrations/20270115120000_seite_zweisprachig.sql
\i supabase/migrations/20270115120000_seite_zweisprachig.sql

select set_config('request.jwt.claim.role', 'service_role', false);
-- Ohne en wie bisher
select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"text0001","type":"text","props":{"title":"Gerade","text":"Ich baue."}}]}');
-- Englische Fassung von Abschnitten (auch Listen) und Profiltexten
select public.service_member_save_page('00000000-0000-0000-0000-000000000002', $j${"v":2,"theme":{"preset":"xyntal"},
  "en":{"headline":"Founder of Xyntal","about":"I build Xyntal.","pitch":"Building Xyntal","links":{"11111111-1111-1111-1111-111111111111":"GitHub account"}},
  "sections":[
  {"id":"text0001","type":"text","props":{"title":"Gerade","text":"Ich baue."},"en":{"title":"Right now","text":"I'm building."}},
  {"id":"knop0001","type":"buttons","props":{"items":[{"label":"Schreib mir","url":"https://a.example.com"}]},"en":{"items":[{"label":"Write me","url":"https://a.example.com"}]}}]}$j$);
select public.service_member_save_page_draft('00000000-0000-0000-0000-000000000002',
  '{"v":2,"sections":[{"id":"text0001","type":"text","props":{"title":"Gerade"},"en":{"title":"Right now"}}]}');
-- Die englische Fassung hält dieselben Regeln: unbekanntes Feld, zu lang, Inhaltsfilter, falsche Form
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"text0001","type":"text","props":{"title":"a"},"en":{"bogus":"x"}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"knop0001","type":"buttons","props":{"items":[]},"en":{"items":[{"label":"x","url":"javascript:alert(1)"}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"text0001","type":"text","props":{"title":"a","text":"b"},"en":{"text":"du arschloch"}}]}')$$, 'P0001', 'XYNTAL_MODERATION:beleidigung');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[
  {"id":"text0001","type":"text","props":{"title":"a"},"en":"Hallo"}]}')$$, '22023', 'invalid section');
-- Profiltexte: nur bekannte Felder, Längen, Link-Namen, Inhaltsfilter
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"en":{"name":"Nico"},"sections":[]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', jsonb_build_object('v', 2, 'sections', '[]'::jsonb, 'en', jsonb_build_object('headline', repeat('x', 121))))$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"en":{"links":{"a b":"x"}},"sections":[]}')$$, '22023', 'invalid page');
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"en":{"about":"arschloch"},"sections":[]}')$$, 'P0001', 'XYNTAL_MODERATION:beleidigung');
-- Unbekannte Schlüssel der Seite bleiben verboten
select xtest.expect_fail($$select public.service_member_save_page('00000000-0000-0000-0000-000000000002', '{"v":2,"fr":{},"sections":[]}')$$, '22023', 'invalid page');
select set_config('request.jwt.claim.role', '', false);

select 'seite_zweisprachig: alle Tests bestanden';
