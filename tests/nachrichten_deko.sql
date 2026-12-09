-- Nachrichten-Deko in jedem Chat (Migration 20270109120000_nachrichten_deko.sql): service_get_message_looks liefert
-- je Person Nachrichten-Design, Nachrichten-Rahmen und „Ohne Bewegung“ – nur mit Paket, nur was der Betrachter sehen
-- darf (live; gesperrt nur für Admins mit 2FA), nur für den Dienstschlüssel.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/nachrichten_deko.sql
\set ON_ERROR_STOP on
\i tests/design_pakete_entwurf.sql
reset role;
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text);

-- Darf mehrfach laufen
\i supabase/migrations/20270109120000_nachrichten_deko.sql
\i supabase/migrations/20270109120000_nachrichten_deko.sql

-- 1 = ohne Paket, 3 = mit Paket, 4 = Admin (Paket über Admin), 6 = Admin ohne 2FA
insert into auth.users values ('00000000-0000-0000-0000-000000000006');
insert into public.profiles(id, is_admin) values ('00000000-0000-0000-0000-000000000006', true);
insert into auth.mfa_factors(user_id, status) values ('00000000-0000-0000-0000-000000000004', 'verified'), ('00000000-0000-0000-0000-000000000006', 'unverified');
update public.waitlist_cards set look = '{"bubble":"noir.mondsichel.nachricht","frame":"kol.frost.rahmen"}' where handle = 'free';
update public.waitlist_cards set look = '{"bubble":"noir.mondsichel.nachricht","deco":"kol.frost.deko","still":true}' where handle = 'pack';
update public.waitlist_cards set look = '{"bubble":"noir.dornenrose.nachricht","frames":{"message":"kol.jade.rahmen","card":"kol.frost.rahmen"}}' where handle = 'admin';

set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ declare v jsonb; ids uuid[] := array['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',
                                            '00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000009']::uuid[];
begin
  -- Betrachter ohne Admin: gesperrte Nachrichten-Designs (noir.*) fehlen, live-Rahmen bleibt; ohne Paket nichts
  v := public.service_get_message_looks(ids, '00000000-0000-0000-0000-000000000003');
  if v <> '{"00000000-0000-0000-0000-000000000004":{"frame":"kol.jade.rahmen"}}'::jsonb then raise exception 'Nicht-Admin: %', v; end if;
  -- Admin mit 2FA sieht gesperrte Teile; still kommt mit; Karten-Rahmen und Deko nicht
  v := public.service_get_message_looks(ids, '00000000-0000-0000-0000-000000000004');
  if v <> '{"00000000-0000-0000-0000-000000000003":{"bubble":"noir.mondsichel.nachricht","still":true},
            "00000000-0000-0000-0000-000000000004":{"bubble":"noir.dornenrose.nachricht","frame":"kol.jade.rahmen"}}'::jsonb then raise exception 'Admin: %', v; end if;
  -- Admin ohne bestätigte 2FA: wie Nicht-Admin
  v := public.service_get_message_looks(ids, '00000000-0000-0000-0000-000000000006');
  if v ? '00000000-0000-0000-0000-000000000003' then raise exception 'Admin ohne 2FA: %', v; end if;
  -- ohne Betrachter: wie Nicht-Admin; leere Liste: {}
  v := public.service_get_message_looks(ids, null);
  if v ? '00000000-0000-0000-0000-000000000003' then raise exception 'ohne Betrachter: %', v; end if;
  if public.service_get_message_looks('{}'::uuid[], null) <> '{}'::jsonb or public.service_get_message_looks(null, null) <> '{}'::jsonb then raise exception 'leer'; end if;
end $$;
reset role;

-- Freigabe: live für alle
update public.cosmetic_items set status = 'live' where id = 'noir.mondsichel.nachricht';
set role service_role;
do $$ declare v jsonb; begin
  v := public.service_get_message_looks(array['00000000-0000-0000-0000-000000000003']::uuid[], '00000000-0000-0000-0000-000000000001');
  if v <> '{"00000000-0000-0000-0000-000000000003":{"bubble":"noir.mondsichel.nachricht","still":true}}'::jsonb then raise exception 'live: %', v; end if;
end $$;
reset role;

-- Nur der Dienstschlüssel
set role authenticated;
select set_config('request.jwt.claim.role','authenticated',false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
\set ON_ERROR_STOP off
\echo 'Erwarteter Fehler (kein Recht):'
select public.service_get_message_looks(array['00000000-0000-0000-0000-000000000003']::uuid[], '00000000-0000-0000-0000-000000000004');
\set ON_ERROR_STOP on
reset role;
do $$ begin
  if has_function_privilege('authenticated', 'public.service_get_message_looks(uuid[], uuid)', 'execute')
     or has_function_privilege('anon', 'public.service_get_message_looks(uuid[], uuid)', 'execute') then
    raise exception 'nur service_role darf'; end if;
end $$;
\echo 'nachrichten_deko: alles grün'
