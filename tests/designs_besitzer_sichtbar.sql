-- Designs, die jemand besitzt, sehen alle (Migration 20270112120000_designs_besitzer_sichtbar.sql): gesperrte Teile
-- ('admin_only') eines Admins (2FA) sieht jeder Betrachter, auf der Karte (card_look_clean) und im Chat
-- (service_get_message_looks). Gesperrte Teile eines Nicht-Admins und Entwürfe bleiben verborgen; Speichern unverändert.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/designs_besitzer_sichtbar.sql
\set ON_ERROR_STOP on
\i tests/design_pakete_entwurf.sql
reset role;
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text);
\i supabase/migrations/20270109120000_nachrichten_deko.sql

-- Darf mehrfach laufen
\i supabase/migrations/20270112120000_designs_besitzer_sichtbar.sql
\i supabase/migrations/20270112120000_designs_besitzer_sichtbar.sql

-- 3 = Mitglied mit Paket, 4 = Admin mit 2FA, 6 = Admin ohne 2FA
insert into auth.users values ('00000000-0000-0000-0000-000000000006');
insert into public.profiles(id, is_admin) values ('00000000-0000-0000-0000-000000000006', true);
insert into public.waitlist_cards(user_id, handle, name) values ('00000000-0000-0000-0000-000000000006', 'admin2', 'Admin2');
insert into auth.mfa_factors(user_id, status) values ('00000000-0000-0000-0000-000000000004', 'verified'), ('00000000-0000-0000-0000-000000000006', 'unverified');
insert into public.cosmetic_items(id, typ, status) values ('test.entwurf.rahmen', 'frame', 'entwurf');
update public.waitlist_cards set look = '{"bubble":"noir.mondsichel.nachricht","frame":"noir.mondsichel.rahmen"}' where handle = 'pack';
update public.waitlist_cards set look = '{"bubble":"noir.dornenrose.nachricht","frame":"noir.dornenrose.rahmen","deco":"test.entwurf.rahmen","frames":{"message":"noir.mondsichel.rahmen","card":"noir.dornenrose.rahmen"}}' where handle = 'admin';
update public.waitlist_cards set look = '{"bubble":"noir.dornenrose.nachricht"}' where handle = 'admin2';

-- Chat: Mitglied (3) sieht die gesperrte Deko des Admins (4), nicht die eigene gesperrte und nicht die des Admins ohne 2FA
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ declare v jsonb; begin
  v := public.service_get_message_looks(array['00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000004',
                                              '00000000-0000-0000-0000-000000000006']::uuid[], '00000000-0000-0000-0000-000000000003');
  if v <> '{"00000000-0000-0000-0000-000000000004":{"bubble":"noir.dornenrose.nachricht","frame":"noir.mondsichel.rahmen"}}'::jsonb then
    raise exception 'Chat, Mitglied: %', v; end if;
  v := public.service_get_message_looks(array['00000000-0000-0000-0000-000000000004']::uuid[], null);
  if not (v ? '00000000-0000-0000-0000-000000000004') then raise exception 'Chat, ohne Betrachter: %', v; end if;
end $$;
reset role;

-- Karte: für jeden Betrachter (ohne Sitzung = kein Admin) Admin-Teile ja, Entwurf nein; Mitglied-Teile gesperrt nein
do $$ declare v jsonb; begin
  v := public.card_look_clean((select look from public.waitlist_cards where handle = 'admin'), '00000000-0000-0000-0000-000000000004', true);
  if v->>'bubble' is distinct from 'noir.dornenrose.nachricht' or v->>'frame' is distinct from 'noir.dornenrose.rahmen'
     or v->'frames'->>'card' is distinct from 'noir.dornenrose.rahmen' or v ? 'deco' then raise exception 'Karte Admin: %', v; end if;
  v := public.card_look_clean((select look from public.waitlist_cards where handle = 'pack'), '00000000-0000-0000-0000-000000000003', true);
  if v ? 'bubble' or v ? 'frame' then raise exception 'Karte Mitglied: %', v; end if;
  v := public.card_look_clean((select look from public.waitlist_cards where handle = 'admin2'), '00000000-0000-0000-0000-000000000006', true);
  if v ? 'bubble' then raise exception 'Karte Admin ohne 2FA: %', v; end if;
end $$;

-- Speichern: Mitglied kann gesperrte Teile weiter nicht neu wählen
update public.waitlist_cards set look = '{}' where handle = 'pack';
set role authenticated;
select set_config('request.jwt.claim.role','authenticated',false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select public.save_my_card_look('{"bubble":"noir.mondsichel.nachricht","frame":"kol.frost.rahmen"}');
reset role;
do $$ declare v jsonb := (select look from public.waitlist_cards where handle = 'pack'); begin
  if v ? 'bubble' or v->>'frame' is distinct from 'kol.frost.rahmen' then raise exception 'Speichern Mitglied: %', v; end if;
end $$;

-- Nur intern
do $$ begin
  if has_function_privilege('authenticated', 'public.cosmetic_shown(text, uuid)', 'execute')
     or has_function_privilege('anon', 'public.cosmetic_owner_admin(uuid)', 'execute') then raise exception 'zu offen'; end if;
end $$;
\echo 'designs_besitzer_sichtbar: alles grün'
