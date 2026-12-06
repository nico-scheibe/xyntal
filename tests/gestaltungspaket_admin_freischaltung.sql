-- Migration 20261231120000_gestaltungspaket_admin_freischaltung.sql: ergänzt 'gestaltung', behält die übrigen
-- Einträge, läuft mehrfach. Ausschließlich separate leere lokale DB (als Superuser).
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/gestaltungspaket_admin_freischaltung.sql
\set ON_ERROR_STOP on
create function public.exclusive_designs() returns text[] language sql immutable set search_path = ''
  as $$ select array['snow', 'herbst']::text[] $$;
\i supabase/migrations/20261231120000_gestaltungspaket_admin_freischaltung.sql
\i supabase/migrations/20261231120000_gestaltungspaket_admin_freischaltung.sql
do $$ begin
  assert public.exclusive_designs() = array['snow', 'herbst', 'gestaltung']::text[], 'Liste: ' || public.exclusive_designs()::text;
  assert (select p.provolatile = 'i' and p.proconfig = array['search_path=""'] from pg_proc p
           where p.oid = 'public.exclusive_designs()'::regprocedure), 'immutable und search_path';
end $$;
\echo 'gestaltungspaket_admin_freischaltung: alle Prüfungen bestanden'
