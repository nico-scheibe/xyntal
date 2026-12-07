-- Gemeinsame Prüfung #415 + #403 (Migration 20270103120000_baukasten_gemeinsam.sql), Fälle aus tests/baukasten_widgets_gutscheine.sql.
-- Baukasten-Widgets, Premium-Designs und Gutscheine (Migration 20270101120000_baukasten_widgets_gutscheine.sql). Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/baukasten_widgets_gutscheine.sql
\set ON_ERROR_STOP on

-- Rollen wie in Supabase
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

-- Stubs (wie tests/custom_page.sql): auth, storage, Profile, Karten, Inhaltsfilter, 2FA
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
-- 2FA: in dieser Testumgebung immer erfüllt (die echte Prüfung steht in 017_security.sql / 20261109120000_security_hardening.sql)
create function public.mfa_ok() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false) and public.mfa_ok() $$;
-- Inhaltsfilter (vereinfacht wie 20261028150000_content_safety.sql)
create function public.content_problem(p text) returns text language sql stable as $$ select case when lower(coalesce(p,'')) ~ 'arschloch' then 'beleidigung' end $$;

create function public.card_contact_hidden(p_id uuid) returns boolean language sql stable as $$ select false $$;
create function public.link_window_open(p_from timestamptz, p_until timestamptz) returns boolean language sql stable as $$ select true $$;

-- Vorgaben: Seite, Vorlagen, Versionen (Kette wie in tests/custom_page.sql)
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

-- Testkonten: 1 Plus (mit Karte), 2 ohne Plus (mit Karte)
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'plus@x.de'), ('00000000-0000-0000-0000-000000000002', 'frei@x.de');
insert into public.profiles(id, is_premium) values ('00000000-0000-0000-0000-000000000001', true), ('00000000-0000-0000-0000-000000000002', false);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000001', 'plus', 'Plus'), ('00000000-0000-0000-0000-000000000002', 'frei', 'Frei');

-- Die Migration zweimal ausführen (darf mehrfach laufen)
\i supabase/migrations/20261226120000_profil_baukasten.sql
\i supabase/migrations/20261226120000_profil_baukasten.sql

-- Hilfsfunktion: erwartet einen Fehler mit SQLSTATE und Textanfang (wie tests/design_unlocks.sql)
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

-- Admin-Konto 3 (Konten 1 = Plus, 2 = ohne Plus)
insert into auth.users values ('00000000-0000-0000-0000-000000000003', 'admin@x.de');
insert into public.profiles(id, is_admin) values ('00000000-0000-0000-0000-000000000003', true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000003', 'admin', 'Admin');

-- Reihenfolge wie auf dem Server: #415, dann #403, dann die gemeinsame Prüfung (zweimal: darf mehrfach laufen)
\i supabase/migrations/20261231140000_versteckte_abschnitte.sql
\i supabase/migrations/20261231150000_baukasten_ausbau.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270101120000_baukasten_widgets_gutscheine.sql
\i supabase/migrations/20270103120000_baukasten_gemeinsam.sql
\i supabase/migrations/20270103120000_baukasten_gemeinsam.sql

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select xtest.expect_fail($$select public.design_pack_ok('00000000-0000-0000-0000-000000000002')$$, '42501', 'permission denied');

-- 1) Neue Widgets ohne Paket
select public.save_my_page($j${"v":2,"theme":{"preset":"business"},"sections":[
  {"id":"timer001","type":"timer","variant":"big","props":{"title":"Launch","until":"2027-01-31T19:00:00.000Z","done":"Live!","label":"","url":""}},
  {"id":"prod0001","type":"products","variant":"spotlight","props":{"label":"Kaufen","items":[{"src":"00000000-0000-0000-0000-000000000002/11111111-1111-1111-1111-111111111111.webp","title":"Shirt","text":"","price":"29 €","old":"","badge":"Neu","url":"https://shop.example.com/a"}]}},
  {"id":"pric0001","type":"pricing","props":{"items":[{"title":"Pro","price":"99 €","period":"","text":"A\nB","label":"Los","url":"","hot":true}]}},
  {"id":"book0001","type":"booking","variant":"split","props":{"title":"Termin","items":[{"when":"Mo 10:00","note":""}],"action":"url","url":"https://cal.example.com/x"}},
  {"id":"team0001","type":"team","props":{"items":[{"src":"","name":"Kim","role":"CTO","url":""}]}},
  {"id":"logo0001","type":"logos","variant":"marquee","props":{"ok":true,"mono":true,"items":[{"src":"","name":"Lumen","url":""}]}},
  {"id":"voic0001","type":"voices","variant":"big","props":{"ok":true,"items":[{"text":"Top","name":"A","role":"","src":"","url":""}]}},
  {"id":"stac0001","type":"stack","props":{"items":[{"name":"Rust","note":""}]}},
  {"id":"repo0001","type":"repos","props":{"items":[{"title":"x/y","text":"","lang":"Go","stars":"12","url":"https://github.com/x/y"}]}},
  {"id":"term0001","type":"terminal","variant":"mac","props":{"title":"~","text":"$ whoami\nich"}},
  {"id":"gall0001","type":"gallery","variant":"row","props":{"ratio":"square","items":[{"src":"","alt":"","caption":""}]}},
  {"id":"bars0001","type":"bars","variant":"rings","props":{"items":[{"label":"Design","value":90}]}},
  {"id":"embe0001","type":"embed","variant":"cinema","props":{"provider":"youtube","eid":"dQw4w9WgXcQ","own":true}}]}$j$);

-- 2) Ungültige Widget-Werte
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"timer001","type":"timer","props":{"until":"morgen"}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"bars0001","type":"bars","props":{"items":[{"label":"x","value":101}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"bars0001","type":"bars","props":{"items":[{"label":"x","value":{"a":1}}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"prod0001","type":"products","props":{"items":[{"url":"javascript:alert(1)"}]}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"team0001","type":"team","props":{"items":[{"src":"00000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.webp"}]}}]}')$$, '22023', 'invalid image');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"book0001","type":"booking","props":{"url":"javascript:x"}}]}')$$, '22023', 'invalid section url');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"pric0001","type":"pricing","props":{"items":[{},{},{},{},{},{},{}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"fx":"x;y"},"sections":[]}')$$, '22023', 'invalid theme');

-- 3) Premium-Theme und Effekt: ohne Paket nein – auch mit Plus nicht
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"preset":"luxe"},"sections":[]}')$$, '42501', 'design pack needed');
select xtest.expect_fail($$select public.save_my_page_draft('{"v":2,"theme":{"fx":"aurora"},"sections":[]}')$$, '42501', 'design pack needed');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"preset":"aurora","fx":"aurora"},"sections":[]}')$$, '42501', 'design pack needed');
do $$ begin if (public.get_my_design_pack()->>'allowed')::boolean then raise exception 'Plus darf kein Paket haben'; end if; end $$;
-- Admin darf
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select public.save_my_page('{"v":2,"theme":{"preset":"noir","fx":"spotlight"},"sections":[]}');
do $$ begin if not (public.get_my_design_pack()->>'allowed')::boolean then raise exception 'Admin muss Paket haben'; end if; end $$;

-- 4) Gutscheine: nur Admins erstellen, sperren, sehen
create temp table vcode(code text, multi text);
grant all on vcode to authenticated;
insert into vcode select public.admin_create_design_voucher(1, 30, 'Test')->>'code', public.admin_create_design_voucher(2, null, 'Zwei')->>'code';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select xtest.expect_fail($$select public.admin_create_design_voucher(1, null, '')$$, '42501', 'Nur für Admins');
select xtest.expect_fail($$select public.admin_design_vouchers()$$, '42501', 'Nur für Admins');
do $$ begin if public.redeem_design_voucher('XY-AAAA-AAAA')->>'error' <> 'invalid' then raise exception 'invalid erwartet'; end if; end $$;
-- Einlösen (Kleinschreibung, ohne Bindestriche) schaltet frei
select public.redeem_design_voucher(lower(replace((select code from vcode), '-', '')));
do $$ begin if not (public.get_my_design_pack()->>'pack')::boolean then raise exception 'Gutschein hat nicht freigeschaltet'; end if; end $$;
select public.save_my_page('{"v":2,"theme":{"preset":"luxe","fx":"beams"},"sections":[]}');
do $$ begin if not (public.redeem_design_voucher((select multi from vcode))->>'already')::boolean then raise exception 'schon freigeschaltet erwartet'; end if; end $$;
-- Verbrauchter Code geht für andere nicht mehr
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin if public.redeem_design_voucher((select code from vcode))->>'error' <> 'used' then raise exception 'used erwartet'; end if; end $$;
-- Gesperrter Code geht nicht
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
do $$ begin if not public.admin_revoke_design_voucher((select multi from vcode)) then raise exception 'Sperren ging nicht'; end if; end $$;
do $$ begin if jsonb_array_length(public.admin_design_vouchers()) <> 2 then raise exception 'Übersicht falsch'; end if; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin if public.redeem_design_voucher((select multi from vcode))->>'error' <> 'invalid' then raise exception 'gesperrt: invalid erwartet'; end if; end $$;
-- Raten wird gebremst
do $$ begin for i in 1..12 loop perform public.redeem_design_voucher('XY-ZZZZ-ZZZZ'); end loop; end $$;
do $$ begin if public.redeem_design_voucher((select code from vcode))->>'error' <> 'too_many' then raise exception 'too_many erwartet'; end if; end $$;

-- Gemeinsame Prüfung: Abschnitte aus #403, die es nicht mehr gibt, und Felder aus #403 in den Abschnitten von #415
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"revi0001","type":"reviews","props":{}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"voic0001","type":"voices","props":{"items":[{"text":"a","name":"b","stars":5}]}}]}')$$, '22023', 'invalid section');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"gall0001","type":"gallery","variant":"strip","props":{}}]}')$$, '22023', 'invalid section');
-- Regeln von #415 gelten weiter: mehrere Overlays und freie Schrift-Mischung nur mit Plus
select xtest.expect_fail($$select public.save_my_page('{"v":2,"sections":[{"id":"text0001","type":"text","ov":[{"k":"grain"},{"k":"dots"}],"props":{}}]}')$$, '42501', 'overlays needs plus');
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"font":"plex","fontHead":"serif"},"sections":[]}')$$, '42501', 'font mix needs plus');
-- Effekt ohne Paket abgelehnt, als Admin (Konto 3) zusammen mit Abschnitten beider PRs gespeichert
reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000000004', 'neu@x.de');
insert into public.profiles(id, is_premium) values ('00000000-0000-0000-0000-000000000004', true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000004', 'neu', 'Neu');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', false);
-- Plus allein reicht nicht
select xtest.expect_fail($$select public.save_my_page('{"v":2,"theme":{"fx":"aurora"},"sections":[]}')$$, '42501', 'design pack needed');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
select public.save_my_page('{"v":2,"theme":{"preset":"luxe","fx":"aurora","fontHead":"serif"},"sections":[{"id":"clubx001","type":"club","props":{"since":true}},{"id":"timer001","type":"timer","props":{"until":"2027-01-01T10:00:00.000Z"}},{"id":"nowx0001","type":"now","props":{"status":"open","stamp":"2026-12"}}]}');

reset role;
select 'baukasten_gemeinsam: alle Tests bestanden' as ergebnis;
