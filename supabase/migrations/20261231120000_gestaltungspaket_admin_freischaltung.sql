-- Gestaltungspaket im Admin-Bereich von Hand freischalten (Konsole: unlock <Konto> gestaltung <Grund>).
-- admin_design_unlock() nimmt nur Designs aus exclusive_designs(); 20261228120000 konnte 'gestaltung'
-- dort nicht ergänzen, weil die Funktion in Produktion supabase_admin gehört.
--
-- AUSFÜHREN ALS EIGENTÜMER (supabase_admin), nicht als postgres:
--   docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < diese-datei.sql
-- Ergänzt 'gestaltung' zur laufenden Liste (übrige Einträge bleiben, Reihenfolge auch). Darf mehrfach laufen.
-- Test: tests/gestaltungspaket_admin_freischaltung.sql
begin;

do $do$
declare
  v_owner text;
  v_list text[];
begin
  select pg_catalog.pg_get_userbyid(p.proowner) into v_owner
    from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.exclusive_designs()');
  if v_owner is null then
    raise exception 'exclusive_designs() fehlt – erst 20261111120000_design_unlocks.sql einspielen';
  end if;
  if v_owner <> current_user and not exists (select 1 from pg_catalog.pg_roles r where r.rolname = current_user and r.rolsuper) then
    raise exception 'exclusive_designs() gehört %, bitte als % ausführen (psql -U %)', v_owner, v_owner, v_owner;
  end if;
  v_list := public.exclusive_designs();
  if 'gestaltung' = any (v_list) then
    raise notice 'exclusive_designs() enthält gestaltung schon: %', v_list;
    return;
  end if;
  v_list := v_list || 'gestaltung'::text;
  execute format(
    'create or replace function public.exclusive_designs() returns text[] language sql immutable set search_path = %L as %L',
    '', format('select %L::text[]', v_list::text));
  raise notice 'exclusive_designs() jetzt: %', public.exclusive_designs();
end
$do$;

commit;
