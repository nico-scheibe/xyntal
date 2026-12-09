-- Namensschild in den Chats (Migration 20270113120000_namensschild_chats.sql): service_get_message_looks liefert
-- zusätzlich das Namensschild (look.plate), mit denselben Regeln wie die Nachrichten-Deko.
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/namensschild_chats.sql
\set ON_ERROR_STOP on
\i tests/design_pakete_entwurf.sql
reset role;
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text);
\i supabase/migrations/20270109120000_nachrichten_deko.sql
\i supabase/migrations/20270112120000_designs_besitzer_sichtbar.sql
-- Darf mehrfach laufen
\i supabase/migrations/20270113120000_namensschild_chats.sql
\i supabase/migrations/20270113120000_namensschild_chats.sql

-- 1 = ohne Paket, 3 = mit Paket, 4 = Admin mit 2FA
insert into auth.mfa_factors(user_id, status) values ('00000000-0000-0000-0000-000000000004', 'verified');
update public.waitlist_cards set look = '{"plate":"kol.frost.schild"}' where handle = 'free';
update public.waitlist_cards set look = '{"plate":"noir.mondsichel.schild","still":true}' where handle = 'pack';
update public.waitlist_cards set look = '{"plate":"noir.dornenrose.schild","bubble":"noir.dornenrose.nachricht"}' where handle = 'admin';
update public.cosmetic_items set status = 'live' where id = 'noir.rabenschwinge.schild';

set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$ declare v jsonb; ids uuid[] := array['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',
                                            '00000000-0000-0000-0000-000000000004']::uuid[];
begin
  -- Mitglied als Betrachter: Admin-Schild ja (Besitzer Admin), gesperrtes Mitglied-Schild nein, ohne Paket nichts
  v := public.service_get_message_looks(ids, '00000000-0000-0000-0000-000000000003');
  if v <> '{"00000000-0000-0000-0000-000000000004":{"plate":"noir.dornenrose.schild","bubble":"noir.dornenrose.nachricht"}}'::jsonb then
    raise exception 'Mitglied: %', v; end if;
  -- Admin als Betrachter sieht auch das gesperrte Schild des Mitglieds, mit still
  v := public.service_get_message_looks(ids, '00000000-0000-0000-0000-000000000004');
  if v->'00000000-0000-0000-0000-000000000003' <> '{"plate":"noir.mondsichel.schild","still":true}'::jsonb then raise exception 'Admin: %', v; end if;
end $$;
reset role;

-- Live-Schild eines Mitglieds sehen alle; ein Teil anderen Typs zählt nicht als Schild
update public.waitlist_cards set look = '{"plate":"noir.rabenschwinge.schild"}' where handle = 'pack';
update public.waitlist_cards set look = '{"plate":"noir.dornenrose.nachricht"}' where handle = 'admin';
set role service_role;
do $$ declare v jsonb; begin
  v := public.service_get_message_looks(array['00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000004']::uuid[], null);
  if v <> '{"00000000-0000-0000-0000-000000000003":{"plate":"noir.rabenschwinge.schild"}}'::jsonb then raise exception 'live: %', v; end if;
end $$;
reset role;
\echo 'namensschild_chats: alles grün'
