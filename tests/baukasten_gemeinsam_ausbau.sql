-- Fälle von tests/baukasten_ausbau.sql nach 20270101120000 + 20270103120000_baukasten_gemeinsam.sql.
-- Baukasten-Ausbau Release 1 (Migration 20261231150000_baukasten_ausbau.sql). Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner (Datenbank mit Kodierung UTF8, sonst zählen Längen Bytes): psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/baukasten_ausbau.sql
\set ON_ERROR_STOP on

-- Rollen wie in Supabase
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs (wie tests/profil_baukasten.sql): auth, storage, Profile (mit created_at), Karten, Inhaltsfilter, 2FA
create schema auth;
create schema storage;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth, storage to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id bigint generated always as identity, bucket_id text,name text,metadata jsonb);
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to anon,authenticated;
grant usage on sequence storage.objects_id_seq to anon,authenticated;
create table public.profiles(id uuid primary key, is_premium boolean default false, is_admin boolean default false, is_verified boolean default false,
  is_beta_tester boolean default false, banned boolean default false, banned_until timestamptz, headline text, about text, offer text, seek text,
  linkedin text, instagram text, website text, avatar_path text default '', banner_path text default '', created_at timestamptz not null default now());
create table public.waitlist_cards(id uuid primary key default gen_random_uuid(), user_id uuid unique, handle text, name text, role text, level text, skills text[] default '{}',
  hours int, mode text, city text, looking text, pitch text, link text, lang text, design jsonb, is_public boolean default true);
create table public.profile_links(id uuid primary key default gen_random_uuid(), user_id uuid, title text, url text, icon text, position int, active boolean default true,
  created_at timestamptz default now(), visible_from timestamptz, visible_until timestamptz);
create function public.ban_active(b boolean, u timestamptz) returns boolean language sql immutable as $$ select coalesce(b,false) and (u is null or u > now()) $$;
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
create function public.content_problem(p text) returns text language sql stable as $$ select case when lower(coalesce(p,'')) ~ 'arschloch' then 'beleidigung' end $$;
create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;
create function public.link_window_open(p_from timestamptz, p_until timestamptz) returns boolean language sql stable as $$ select true $$;

-- Kette bis zur bisherigen Fassung (wie tests/profil_baukasten.sql)
\i supabase/migrations/20261108110000_custom_page.sql
\i supabase/migrations/20261108120000_page_blocks.sql
\i supabase/migrations/20261108130000_page_more_elements.sql
\i supabase/migrations/20261108140000_page_animations.sql
\i supabase/migrations/20261108150000_page_embed_own.sql
\i supabase/migrations/20261108160000_page_hover.sql
\i supabase/migrations/20261108170000_page_hover_spotlight.sql
\i supabase/migrations/20261108180000_page_hover_names.sql
\i supabase/migrations/20261108190000_page_extras.sql
\i supabase/migrations/20261108210000_page_pro.sql
\i supabase/migrations/20261108220000_page_media_admin.sql
\i supabase/migrations/20261108230000_page_media_server.sql
\i supabase/migrations/20261111120000_design_unlocks.sql
\i supabase/migrations/20261226120000_profil_baukasten.sql
\i supabase/migrations/20261231140000_versteckte_abschnitte.sql

-- Testkonten: 1 Plus, 2 ohne Plus, 3 Admin + verifiziert, 9 Besucher
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'plus@x.de'), ('00000000-0000-0000-0000-000000000002', 'frei@x.de'),
  ('00000000-0000-0000-0000-000000000003', 'admin@x.de'), ('00000000-0000-0000-0000-000000000009', 'gast@x.de');
insert into public.profiles(id, is_premium, is_admin, is_verified, created_at) values
  ('00000000-0000-0000-0000-000000000001', true, false, false, '2026-03-14 10:00+01'),
  ('00000000-0000-0000-0000-000000000002', false, false, false, '2026-11-30 23:30+00'),  -- in Berlin schon Dezember
  ('00000000-0000-0000-0000-000000000003', false, true, true, '2025-07-01 12:00+02'),
  ('00000000-0000-0000-0000-000000000009', false, false, false, now());
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001', 'plus', 'Plus'),
  ('00000000-0000-0000-0000-000000000002', 'frei', 'Frei'), ('00000000-0000-0000-0000-000000000003', 'chef', 'Chef');

-- Hilfsfunktion: erwartet einen Fehler mit SQLSTATE und Textanfang (wie tests/profil_baukasten.sql)
create schema xtest;
grant usage on schema xtest to anon, authenticated;
create function xtest.expect_fail(p_sql text, p_state text, p_msg text) returns void language plpgsql as $$
declare v_state text := null; v_err text := null;
begin
  begin
    execute p_sql;
  exception when others then
    v_state := sqlstate; v_err := sqlerrm;
  end;
  if v_err is null or v_state <> p_state or v_err not like (p_msg || '%') then
    raise exception 'erwarteter Fehler % (%) fehlt, erhalten: % (%) bei: %', p_msg, p_state, coalesce(v_err, 'kein Fehler'), v_state, p_sql;
  end if;
end $$;
grant execute on function xtest.expect_fail(text, text, text) to anon, authenticated;

-- ---------- 1) Bestehende Seiten: Ergebnis der alten Prüfung festhalten ----------
-- Gültige und ungültige Seiten der bisherigen Formate (frei und Baukasten); nach der Migration muss jede genau gleich ausgehen.
create table xtest.pages(n int primary key, uid uuid, page jsonb, before text, after text);
insert into xtest.pages(n, uid, page) values
  (1, '00000000-0000-0000-0000-000000000002', '{"items":[{"type":"text","text":"Hallo"}]}'),
  (2, '00000000-0000-0000-0000-000000000002', '{"v":1,"items":[],"ov":["aurora","stars"]}'),
  (3, '00000000-0000-0000-0000-000000000002', '{"items":[{"type":"nope"}]}'),
  (4, '00000000-0000-0000-0000-000000000002', $j${"v":2,"theme":{"preset":"paper","accent":"#2f6f68","font":"serif"},"css":"",
    "sections":[{"id":"hero1234","type":"hero","variant":"split","hidden":false,"bg":"none","pad":"m","align":"left","anim":"none","name":"","props":{"kicker":"","title":"","text":"","facts":true,"cta":true}},
      {"id":"show1234","type":"showcase","variant":"grid","bg":"surface","pad":"l","align":"left","anim":"up","name":"projekte",
       "props":{"title":"Projekte","items":[{"title":"Xyntal","text":"","url":"https://xyntal.com","src":"00000000-0000-0000-0000-000000000002/11111111-1111-1111-1111-111111111111.webp"}]}},
      {"id":"text1234","type":"text","variant":"quote","props":{"title":"Ich","text":"Erst machen"}},
      {"id":"stat1234","type":"stats","props":{"items":[{"value":"5+","label":"Jahre"}]}},
      {"id":"time1234","type":"timeline","props":{"items":[{"when":"2026","title":"Start","text":""}]}},
      {"id":"faq01234","type":"faq","props":{"items":[{"q":"Wer?","a":"Ich"}]}},
      {"id":"embd1234","type":"embed","props":{"provider":"youtube","eid":"dQw4w9WgXcQ","own":true}},
      {"id":"spac1234","type":"spacer","variant":"line","props":{}},
      {"id":"canv1234","type":"canvas","props":{"page":{"v":1,"ov":["grid","network"],"items":[{"type":"text","text":"Alt"}]}}},
      {"id":"cta12345","type":"cta","variant":"banner","props":{"title":"Schreib mir","action":"url","url":"https://example.com"}}]}$j$),
  (5, '00000000-0000-0000-0000-000000000002', '{"v":2.0,"sections":[{"id":"abcd1234","type":"text","props":{"text":"Hallo"}}]}'),
  (6, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[],"css":".x{color:red}"}'),
  (7, '00000000-0000-0000-0000-000000000001', '{"v":2,"sections":[],"css":".x{color:red}"}'),
  (8, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"abcd1234","type":"script"}]}'),
  (9, '00000000-0000-0000-0000-000000000002', '{"v":"2","sections":[]}'),
  (10, '00000000-0000-0000-0000-000000000002', '{"v":2,"theme":{"evil":"1"},"sections":[]}'),
  (11, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"abcd1234","type":"text","onclick":"x"}]}'),
  (12, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"abcd1234","type":"showcase","props":{"items":[{"url":"javascript:alert(1)"}]}}]}'),
  (13, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"abcd1234","type":"code","props":{"html":"<b>x</b>"}}]}'),
  (14, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"abcd1234","type":"faq","props":{"items":[{"q":"Wer?","a":"Du Arschloch"}]}}]}'),
  (15, '00000000-0000-0000-0000-000000000002', '{"items":[],"sections":[]}'),
  (16, '00000000-0000-0000-0000-000000000002', '{"v":2,"theme":{"preset":"xyntal","font":"mono","radius":"round","density":"airy","width":"wide","motion":"none"},"sections":[]}'),
  -- Neues gab es vorher nicht: wurde abgelehnt (und darf es ohne Plus weiter, wo es Plus braucht)
  (17, '00000000-0000-0000-0000-000000000002', '{"v":2,"sections":[{"id":"abcd1234","type":"gallery","props":{}}]}'),
  (18, '00000000-0000-0000-0000-000000000002', '{"v":2,"theme":{"fontHead":"plex"},"sections":[]}');
create function xtest.try_check(p_page jsonb, p_uid uuid) returns text language plpgsql as $$
begin
  perform public.page_check(p_page, p_uid);
  return 'ok';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end $$;
update xtest.pages set before = xtest.try_check(page, uid);

-- ---------- 2) Die Migration zweimal ausführen (darf mehrfach laufen) ----------
\i supabase/migrations/20261231150000_baukasten_ausbau.sql
\i supabase/migrations/20261231150000_baukasten_ausbau.sql
-- Danach #403 (überschreibt page_check) und die gemeinsame Prüfung: alle Fälle von #415 müssen weiter gelten
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270103120000_baukasten_gemeinsam.sql

update xtest.pages set after = xtest.try_check(page, uid);
do $$ declare r record;
begin
  for r in select * from xtest.pages where n <= 16 and before is distinct from after loop
    raise exception 'Seite % geht anders aus: vorher %, nachher %', r.n, r.before, r.after;
  end loop;
  if (select count(*) from xtest.pages where n <= 16 and before = 'ok') < 6 then raise exception 'zu wenige gültige Altseiten im Vergleich'; end if;
  -- Neues lehnte die alte Prüfung ab, die neue nimmt es an
  if (select before from xtest.pages where n = 17) not like '22023%' or (select after from xtest.pages where n = 17) <> 'ok' then raise exception 'gallery vorher/nachher falsch'; end if;
  if (select before from xtest.pages where n = 18) not like '22023%' or (select after from xtest.pages where n = 18) <> 'ok' then raise exception 'fontHead vorher/nachher falsch'; end if;
end $$;

-- Rechte: die Prüfungen sind nicht aufrufbar
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select xtest.expect_fail($$select public.page_check('{}', '00000000-0000-0000-0000-000000000002')$$, '42501', 'permission denied');
select xtest.expect_fail($$select public.page_check_fields('{}', '{}', '00000000-0000-0000-0000-000000000002')$$, '42501', 'permission denied');

-- ---------- 3) Die sechs neuen Abschnitte ohne Plus ----------
select public.save_my_page($j${"v":2,"theme":{"preset":"xyntal"},"css":"","sections":[
  {"id":"gall1234","type":"gallery","variant":"mosaic","hidden":false,"bg":"none","pad":"m","align":"left","anim":"none","name":"","ov":[],
   "props":{"title":"Galerie","ratio":"portrait","items":[{"src":"00000000-0000-0000-0000-000000000002/11111111-1111-1111-1111-111111111111.webp","alt":"Team","caption":"Hackathon"},
     {"src":"s/00000000-0000-0000-0000-000000000002/22222222-2222-2222-2222-222222222222.jpg","alt":"","caption":""},{"src":"","alt":"","caption":""}]}},
  {"id":"voic1234","type":"voices","variant":"big","props":{"title":"Das sagen andere","ok":true,"items":[{"text":"Super Arbeit","name":"Anna","role":"Gründerin, Studio Nord","src":"","url":"https://example.com/anna"}]}},
  {"id":"logo1234","type":"logos","variant":"marquee","props":{"title":"","mono":true,"ok":false,"items":[{"src":"","name":"Firma","url":""}]}},
  {"id":"now01234","type":"now","variant":"line","props":{"status":"hiring","title":"Lernplattform","text":"Für Azubis","url":"https://example.com","stamp":"2026-12"}},
  {"id":"mott1234","type":"motto","variant":"quote","props":{"text":"Erst machen, dann reden.","author":""}},
  {"id":"club1234","type":"club","variant":"card","props":{"title":"","since":false,"join":true}}]}$j$);
-- Felder dürfen fehlen, now ohne Stand
select public.save_my_page('{"v":2,"sections":[{"id":"now01234","type":"now","props":{"stamp":""}},{"id":"club1234","type":"club"},{"id":"gall1234","type":"gallery","props":{"items":[]}}]}');
select public.save_my_page_draft('{"v":2,"sections":[{"id":"mott1234","type":"motto","props":{"text":"Hallo"}}]}');

-- ---------- 4) Ungültige neue Abschnitte ----------
reset role;
create function xtest.bad(p_sec text, p_msg text default 'invalid section') returns void language plpgsql as $$
begin
  perform xtest.expect_fail(format('select public.save_my_page(%L)', '{"v":2,"sections":[' || p_sec || ']}'), '22023', p_msg);
end $$;
grant execute on function xtest.bad(text, text) to authenticated;
set role authenticated;
-- unbekannte Felder, falsche Typen, Auswahlwerte, Varianten
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"onclick":"x"}}');
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"ratio":"wide"}}');
select xtest.bad('{"id":"abcd1234","type":"gallery","variant":"slider","props":{}}');
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"items":[{"src":"","alt":"","caption":"","x":1}]}}');
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"items":["bild"]}}');
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"items":{}}}');
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"title":5}}');
select xtest.bad('{"id":"abcd1234","type":"voices","props":{"ok":"true"}}');
select xtest.bad('{"id":"abcd1234","type":"logos","props":{"mono":1}}');
select xtest.bad('{"id":"abcd1234","type":"now","props":{"status":"x"}}');
select xtest.bad('{"id":"abcd1234","type":"club","props":{"badges":["admin"]}}');
select xtest.bad('{"id":"abcd1234","type":"club","variant":"big"}');
select xtest.bad('{"id":"abcd1234","type":"motto","variant":"lead","props":{}}');
-- Höchstlängen
select xtest.bad(format('{"id":"abcd1234","type":"gallery","props":{"title":"%s"}}', repeat('a', 81)));
select public.save_my_page(format('{"v":2,"sections":[{"id":"abcd1234","type":"gallery","props":{"title":"%s"}}]}', repeat('ä', 80))::jsonb);
select xtest.bad(format('{"id":"abcd1234","type":"gallery","props":{"items":[{"alt":"%s"}]}}', repeat('a', 121)));
select xtest.bad(format('{"id":"abcd1234","type":"gallery","props":{"items":[{"caption":"%s"}]}}', repeat('a', 121)));
select xtest.bad(format('{"id":"abcd1234","type":"voices","props":{"items":[{"text":"%s"}]}}', repeat('a', 401)));
select xtest.bad(format('{"id":"abcd1234","type":"voices","props":{"items":[{"name":"%s"}]}}', repeat('a', 61)));
select xtest.bad(format('{"id":"abcd1234","type":"voices","props":{"items":[{"role":"%s"}]}}', repeat('a', 81)));
select xtest.bad(format('{"id":"abcd1234","type":"logos","props":{"items":[{"name":"%s"}]}}', repeat('a', 61)));
select xtest.bad(format('{"id":"abcd1234","type":"now","props":{"title":"%s"}}', repeat('a', 81)));
select xtest.bad(format('{"id":"abcd1234","type":"now","props":{"text":"%s"}}', repeat('a', 401)));
select xtest.bad(format('{"id":"abcd1234","type":"motto","props":{"text":"%s"}}', repeat('a', 201)));
select public.save_my_page(format('{"v":2,"sections":[{"id":"abcd1234","type":"motto","props":{"text":"%s"}}]}', repeat('a', 200))::jsonb);
select xtest.bad(format('{"id":"abcd1234","type":"motto","props":{"author":"%s"}}', repeat('a', 81)));
select xtest.bad(format('{"id":"abcd1234","type":"club","props":{"title":"%s"}}', repeat('a', 81)));
-- Anzahl der Einträge
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"items":[{},{},{},{},{},{},{},{},{},{},{},{},{}]}}');
select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"gallery","props":{"items":[{},{},{},{},{},{},{},{},{},{},{},{}]}}]}');
select xtest.bad('{"id":"abcd1234","type":"voices","props":{"items":[{},{},{},{},{},{},{}]}}');
select xtest.bad('{"id":"abcd1234","type":"logos","props":{"items":[{},{},{},{},{},{},{},{},{},{},{},{},{}]}}');
-- Bilder nur aus dem eigenen Ordner, Links nur http(s)
select xtest.bad('{"id":"abcd1234","type":"gallery","props":{"items":[{"src":"00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.webp"}]}}', 'invalid image');
select xtest.bad('{"id":"abcd1234","type":"voices","props":{"items":[{"src":"https://evil.example/x.png"}]}}', 'invalid image');
select xtest.bad('{"id":"abcd1234","type":"logos","props":{"items":[{"src":"00000000-0000-0000-0000-000000000002/../x.webp"}]}}', 'invalid image');
select xtest.bad('{"id":"abcd1234","type":"voices","props":{"items":[{"url":"javascript:alert(1)"}]}}', 'invalid section url');
select xtest.bad('{"id":"abcd1234","type":"logos","props":{"items":[{"url":"data:text/html,x"}]}}', 'invalid section url');
select xtest.bad('{"id":"abcd1234","type":"now","props":{"url":"javascript:alert(1)"}}', 'invalid section url');
-- Stand von „Gerade dran“: leer oder YYYY-MM
select xtest.bad('{"id":"abcd1234","type":"now","props":{"stamp":"2026-1"}}');
select xtest.bad('{"id":"abcd1234","type":"now","props":{"stamp":"2026-13"}}');
select xtest.bad('{"id":"abcd1234","type":"now","props":{"stamp":"Dez. 2026"}}');
select xtest.bad('{"id":"abcd1234","type":"now","props":{"stamp":"2026-12-07"}}');
select xtest.bad('{"id":"abcd1234","type":"now","props":{"stamp":202612}}');
-- Xyntal-Club höchstens einmal (auch versteckt)
select xtest.bad('{"id":"club0001","type":"club"},{"id":"club0002","type":"club","hidden":true}');
-- Inhaltsfilter gilt auch für die neuen Texte
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"voices","props":{"items":[{"text":"Du Arschloch","name":"X"}]}}]}')$$, 'P0001', 'XYNTAL_MODERATION:beleidigung');

-- ---------- 5) Overlays je Abschnitt ----------
select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text","ov":[{"k":"glow","c":"accent","o":40,"d":3,"m":true}],"props":{"text":"x"}},
  {"id":"abcd1235","type":"hero","ov":[{"k":"waves"}]},{"id":"abcd1236","type":"about","ov":[{"k":"grain","o":60,"c":"#a1B2c3","m":false}]},{"id":"abcd1237","type":"club","ov":null}]}');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text","ov":[{"k":"glow"},{"k":"grain"}]}]}')$$, '42501', 'overlays needs plus');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":2,"sections":[{"id":"abcd1234","type":"text","ov":[{"k":"glow"},{"k":"grain"}]}]}')$$, '42501', 'overlays needs plus');
select xtest.bad('{"id":"abcd1234","type":"text","ov":{"k":"glow"}}', 'invalid overlays');
select xtest.bad('{"id":"abcd1234","type":"text","ov":["glow"]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"snow"}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"Glow"}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","x":1}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","c":"red"}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","c":"url(x)"}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","o":5}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","o":105}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","o":42}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","o":"40"}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"scan","o":65}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"vignette","o":100}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","d":0}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","d":6}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","d":2.5}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","d":"3"}]}', 'invalid overlay');
select xtest.bad('{"id":"abcd1234","type":"text","ov":[{"k":"glow","m":"true"}]}', 'invalid overlay');
-- Freie Fläche: die neuen Overlays glow und waves gehen durch page_check_v1
select public.save_my_page('{"v":2,"sections":[{"id":"canv1234","type":"canvas","props":{"page":{"v":1,"ov":["glow","waves"],"items":[]}}}]}');
select public.save_my_page('{"ov":["glow","waves"],"items":[{"type":"text","text":"x"}]}');

-- ---------- 6) Schriften: fontHead ----------
select public.save_my_page('{"v":2,"theme":{"font":"plex","fontHead":"plex"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"manrope","fontHead":"grotesk"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"plex","fontHead":"archivo"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"manrope","fontHead":"serif"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"serif","fontHead":"serif"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"inter","fontHead":"bricolage"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"plex","fontHead":"mono"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"inter","fontHead":"manrope"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"font":"bricolage","fontHead":"bricolage"},"sections":[]}');
-- ohne font gilt die Schrift des Themes: Papier = serif, Krypto = mono, Kreativ = archivo, sonst plex
select public.save_my_page('{"v":2,"theme":{"preset":"paper","fontHead":"serif"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"preset":"crypto","fontHead":"mono"},"sections":[]}');
select public.save_my_page('{"v":2,"theme":{"fontHead":"archivo"},"sections":[]}');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"preset":"paper","fontHead":"mono"},"sections":[]}')$$, '42501', 'font mix needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"preset":"creative","fontHead":"serif"},"sections":[]}')$$, '42501', 'font mix needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"font":"serif","fontHead":"mono"},"sections":[]}')$$, '42501', 'font mix needs plus');
-- Paare gelten nur in ihrer Richtung (Überschrift/Text)
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"font":"grotesk","fontHead":"manrope"},"sections":[]}')$$, '42501', 'font mix needs plus');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":2,"theme":{"font":"inter","fontHead":"serif"},"sections":[]}')$$, '42501', 'font mix needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"fontHead":"Serif"},"sections":[]}')$$, '22023', 'invalid theme');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"fontHead":""},"sections":[]}')$$, '22023', 'invalid theme');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"fonthead":"plex"},"sections":[]}')$$, '22023', 'invalid theme');

-- ---------- 7) Mit Plus: Mischen und bis zu 3 Overlays ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.save_my_page('{"v":2,"theme":{"font":"serif","fontHead":"mono"},"sections":[{"id":"abcd1234","type":"text","ov":[{"k":"aurora"},{"k":"stars","m":true},{"k":"vignette","o":50}]}]}');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"abcd1234","type":"text","ov":[{"k":"aurora"},{"k":"stars"},{"k":"grid"},{"k":"dots"}]}]}')$$, '22023', 'invalid overlays');
-- Admin zählt wie Plus
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select public.save_my_page('{"v":2,"theme":{"font":"plex","fontHead":"serif"},"sections":[{"id":"club1234","type":"club","variant":"badge","ov":[{"k":"glow"},{"k":"grain"}],"props":{"since":true,"join":true}},
  {"id":"geheim01","type":"text","hidden":true,"props":{"text":"GEHEIM"}}]}');
reset role;

-- ---------- 8) Öffentliche Karte: member_since, Filter unverändert ----------
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare v jsonb;
begin
  v := public.get_public_card('chef');
  if v->>'member_since' is distinct from '2025-07' then raise exception 'member_since falsch: %', v->'member_since'; end if;
  if v->>'is_admin' <> 'true' or v->>'is_verified' <> 'true' then raise exception 'Abzeichen fehlen: %', v; end if;
  if v::text like '%GEHEIM%' or jsonb_array_length(v->'page'->'sections') <> 1 then raise exception 'versteckter Abschnitt sichtbar: %', v->'page'; end if;
  if v->'views' <> 'null'::jsonb then raise exception 'views sichtbar ohne counter: %', v->'views'; end if;
  -- Seite ohne Abschnitt club: kein member_since für Besucher
  if public.get_public_card('plus')->'member_since' <> 'null'::jsonb then raise exception 'member_since ohne club: %', public.get_public_card('plus')->'member_since'; end if;
  -- nichts Genaueres als Jahr und Monat, nie für unbekannte Handles
  if public.get_public_card('chef')::text ~ '2025-07-01' then raise exception 'Datum zu genau'; end if;
  if public.get_public_card('gibtsnicht') is not null then raise exception 'unbekanntes Handle liefert etwas'; end if;
end $$;
reset role;
-- Besitzer sieht alles, auch Aufrufe
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
do $$ declare v jsonb := public.get_public_card('chef');
begin
  if jsonb_array_length(v->'page'->'sections') <> 2 or v->'views' = 'null'::jsonb then raise exception 'Besitzer: Seite oder views falsch: %', v; end if;
  if v->>'member_since' <> '2025-07' then raise exception 'Besitzer: member_since fehlt'; end if;
end $$;
-- Besitzer bekommt member_since auch ohne club; Zeitzone Berlin: 30.11. 23:30 UTC ist schon Dezember
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
do $$ begin
  if public.get_public_card('frei')->>'member_since' is distinct from '2026-12' then raise exception 'member_since Zeitzone: %', public.get_public_card('frei')->'member_since'; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin
  if public.get_public_card('plus')->>'member_since' !~ '^[0-9]{4}-[0-9]{2}$' then raise exception 'member_since Format'; end if;
end $$;
reset role;

-- ---------- 9) member_since nur mit sichtbarem club, voices/logos nur bestätigt ----------
-- Seiten direkt setzen (ohne page_check), dann als Besucher (anon) und Besitzer abfragen
create function xtest.card_as(p_handle text, p_sub text) returns jsonb language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_sub, true);
  return public.get_public_card(p_handle);
end $$;
grant execute on function xtest.card_as(text, text) to anon, authenticated;
do $$
declare
  cases jsonb := jsonb_build_array(
    -- [Seite, member_since für Besucher sichtbar?]
    jsonb_build_array('{"v":2,"sections":[{"id":"c1","type":"club","props":{"since":true}}]}', true),
    jsonb_build_array('{"v":2,"sections":[{"id":"c1","type":"club","props":{}}]}', true),
    jsonb_build_array('{"v":2,"sections":[{"id":"c1","type":"club"}]}', true),
    jsonb_build_array('{"v":2,"sections":[{"id":"c1","type":"club","props":{"since":false}}]}', false),
    jsonb_build_array('{"v":2,"sections":[{"id":"c1","type":"club","hidden":true,"props":{"since":true}}]}', false),
    jsonb_build_array('{"v":2,"sections":[{"id":"t1","type":"text","props":{"text":"club"}}]}', false),
    jsonb_build_array('{"v":1,"sections":[{"id":"c1","type":"club","props":{"since":true}}]}', false),
    jsonb_build_array('{"v":2,"sections":{"type":"club"}}', false),
    jsonb_build_array('{"els":[{"type":"club"}]}', false));
  c jsonb; v jsonb;
begin
  for c in select * from jsonb_array_elements(cases) loop
    update public.waitlist_cards set page = (c->>0)::jsonb where handle = 'frei';
    set local role anon;
    v := xtest.card_as('frei', '');
    if (v->'member_since' <> 'null'::jsonb) <> (c->>1)::boolean then raise exception 'member_since bei %: %', c->>0, v->'member_since'; end if;
    if (c->>1)::boolean and v->>'member_since' <> '2026-12' then raise exception 'member_since Wert: %', v->'member_since'; end if;
    v := xtest.card_as('frei', '00000000-0000-0000-0000-000000000009');
    if (v->'member_since' <> 'null'::jsonb) <> (c->>1)::boolean then raise exception 'member_since (fremd, angemeldet) bei %: %', c->>0, v->'member_since'; end if;
    set local role authenticated;
    if xtest.card_as('frei', '00000000-0000-0000-0000-000000000002')->>'member_since' is distinct from '2026-12' then raise exception 'Besitzer ohne member_since bei %', c->>0; end if;
    reset role;
  end loop;
end $$;

-- voices/logos: Besucher sehen nur Abschnitte mit props.ok = true (Wahrheitswert), Besitzer alle
update public.waitlist_cards set page = '{"v":2,"sections":[
  {"id":"v1","type":"voices","props":{"ok":true,"items":[{"text":"STIMME_OK"}]}},
  {"id":"v2","type":"voices","props":{"ok":false,"items":[{"text":"STIMME_NEIN"}]}},
  {"id":"v3","type":"voices","props":{"items":[{"text":"STIMME_FEHLT"}]}},
  {"id":"v4","type":"voices","props":{"ok":"true","items":[{"text":"STIMME_TEXT"}]}},
  {"id":"l1","type":"logos","props":{"ok":true,"items":[{"name":"LOGO_OK"}]}},
  {"id":"l2","type":"logos","props":{"ok":null,"items":[{"name":"LOGO_NULL"}]}},
  {"id":"l3","type":"logos","items":[{"name":"LOGO_OHNE_PROPS"}]},
  {"id":"l4","type":"logos","hidden":true,"props":{"ok":true,"items":[{"name":"LOGO_VERSTECKT"}]}},
  {"id":"t1","type":"text","props":{"text":"TEXT_OHNE_OK"}},
  {"id":"x1","props":{"text":"OHNE_TYP"}}]}'::jsonb where handle = 'frei';
do $$ declare v jsonb; ids text;
begin
  set local role anon;
  v := xtest.card_as('frei', '');
  select string_agg(s->>'id', ',' order by o) into ids from jsonb_array_elements(v->'page'->'sections') with ordinality x(s, o);
  if ids is distinct from 'v1,l1,t1,x1' then raise exception 'voices/logos-Filter (anon): %', ids; end if;
  if v::text ~ 'STIMME_NEIN|STIMME_FEHLT|STIMME_TEXT|LOGO_NULL|LOGO_OHNE_PROPS|LOGO_VERSTECKT' then raise exception 'unbestätigt sichtbar: %', v->'page'; end if;
  v := xtest.card_as('frei', '00000000-0000-0000-0000-000000000009');
  select string_agg(s->>'id', ',' order by o) into ids from jsonb_array_elements(v->'page'->'sections') with ordinality x(s, o);
  if ids is distinct from 'v1,l1,t1,x1' then raise exception 'voices/logos-Filter (fremd): %', ids; end if;
  set local role authenticated;
  v := xtest.card_as('frei', '00000000-0000-0000-0000-000000000002');
  if jsonb_array_length(v->'page'->'sections') <> 10 then raise exception 'Besitzer sieht nicht alles: %', v->'page'; end if;
  reset role;
end $$;
-- Ohne bestätigte Abschnitte bleibt eine leere Liste (kein null)
update public.waitlist_cards set page = '{"v":2,"sections":[{"id":"v2","type":"voices","props":{"ok":false}}]}'::jsonb where handle = 'frei';
do $$ begin
  set local role anon;
  if xtest.card_as('frei', '')->'page'->'sections' <> '[]'::jsonb then raise exception 'leere Liste erwartet'; end if;
  reset role;
end $$;
-- Gesperrt / nicht öffentlich: nur reserviert, kein member_since
update public.waitlist_cards set is_public = false where handle = 'plus';
do $$ begin
  if public.get_public_card('plus') <> '{"handle":"plus","reserved":true}'::jsonb then raise exception 'reserviert verändert: %', public.get_public_card('plus'); end if;
end $$;
-- Rechte wie bisher
do $$ begin
  if not has_function_privilege('anon', 'public.get_public_card(text)', 'execute') then raise exception 'anon darf nicht'; end if;
  if has_function_privilege('anon', 'public.page_check_fields(jsonb, jsonb, uuid)', 'execute') then raise exception 'page_check_fields offen'; end if;
end $$;

select 'baukasten_ausbau: alle Prüfungen bestanden' as ergebnis;
