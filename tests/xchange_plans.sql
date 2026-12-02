-- Xchange-Tarifabfrage (Migrationen 20261121120000_xchange_plans.sql, 20261122120000_xchange_app_links.sql,
-- 20261202140000_xchange_plans_account.sql). Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/xchange_plans.sql
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema auth;
create table auth.users(id uuid primary key);
create table auth.identities(provider text, provider_id text, user_id uuid);
grant usage on schema public to anon, authenticated;
create table public.profiles(id uuid primary key, plan text not null default 'Free');

\i supabase/migrations/20261121120000_xchange_plans.sql
\i supabase/migrations/20261122120000_xchange_app_links.sql
\i supabase/migrations/20261202140000_xchange_plans_account.sql

insert into public.profiles values
  ('00000000-0000-0000-0000-000000000001', 'Pro'),
  ('00000000-0000-0000-0000-000000000002', 'Free'),
  ('00000000-0000-0000-0000-000000000003', 'Ultra');
insert into auth.identities values
  ('discord', '111111111111111111', '00000000-0000-0000-0000-000000000001'),
  ('discord', '222222222222222222', '00000000-0000-0000-0000-000000000002'),
  ('google',  '333333333333333333', '00000000-0000-0000-0000-000000000003');
insert into public.xchange_bot_keys (key_hash, label)
values (encode(sha256(convert_to('test-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test'),
       (encode(sha256(convert_to('zweiter-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test2');
-- App-Verknüpfungen: Konto 1 hat einen zweiten Discord-Account, Konto 3 nur die App,
-- und 222… ist bei Konto 2 (Website) und Konto 4 (App) eingetragen.
insert into public.profiles values ('00000000-0000-0000-0000-000000000004', 'Plus');
insert into public.xchange_app_links (profile_id, discord_id) values
  ('00000000-0000-0000-0000-000000000001', '444444444444444444'),
  ('00000000-0000-0000-0000-000000000003', '555555555555555555'),
  ('00000000-0000-0000-0000-000000000004', '222222222222222222');

set role anon;

-- Richtiger Schlüssel: nur Discord-Identitäten, unbekannte Kennungen fehlen
do $$
declare n int; p text;
begin
  select count(*) into n from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen',
    array['111111111111111111', '222222222222222222', '333333333333333333', '999999999999999999']);
  if n <> 2 then raise exception 'erwartet 2 Treffer, bekommen %', n; end if;
  select plan into p from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen', array['111111111111111111']);
  if p <> 'Pro' then raise exception 'erwartet Pro, bekommen %', p; end if;
end $$;

-- Konto-Kennung: gleich für zwei Discord-Accounts desselben Kontos, verschieden je Konto
-- und je Bot-Schlüssel, nie die user_id; je Discord-Kennung eine Zeile, Website vor App
do $$
declare
  k1 constant text := 'test-schluessel-mit-mindestens-32-zeichen';
  k2 constant text := 'zweiter-schluessel-mit-mindestens-32-zeichen';
  ids constant text[] := array['111111111111111111', '222222222222222222', '444444444444444444', '555555555555555555'];
  a1 text; a2 text; a4 text; a5 text; b1 text; n int; p text;
begin
  select count(*) into n from public.xchange_plans(k1, ids);
  if n <> 4 then raise exception 'erwartet 4 Zeilen, bekommen %', n; end if;
  select count(distinct discord_id) into n from public.xchange_plans(k1, ids);
  if n <> 4 then raise exception 'erwartet je Discord-Kennung eine Zeile, bekommen % verschiedene', n; end if;
  select account into a1 from public.xchange_plans(k1, ids) where discord_id = '111111111111111111';
  select account, plan into a2, p from public.xchange_plans(k1, ids) where discord_id = '222222222222222222';
  select account into a4 from public.xchange_plans(k1, ids) where discord_id = '444444444444444444';
  select account into a5 from public.xchange_plans(k1, ids) where discord_id = '555555555555555555';
  select account into b1 from public.xchange_plans(k2, ids) where discord_id = '111111111111111111';
  if a1 !~ '^[0-9a-f]{64}$' then raise exception 'Konto-Kennung hat nicht die Form eines SHA-256: %', a1; end if;
  if a1 <> a4 then raise exception 'zwei Discord-Accounts desselben Kontos brauchen dieselbe Kennung'; end if;
  if a1 = a2 or a1 = a5 or a2 = a5 then raise exception 'verschiedene Konten brauchen verschiedene Kennungen'; end if;
  if p <> 'Free' then raise exception 'Website-Verknüpfung muss vor der App gelten, bekommen %', p; end if;
  if a2 <> encode(sha256(convert_to('00000000-0000-0000-0000-000000000002:'
       || encode(sha256(convert_to(k1, 'UTF8')), 'hex'), 'UTF8')), 'hex') then
    raise exception 'Konto-Kennung muss zum Konto der Website-Verknüpfung gehören';
  end if;
  if a1 = b1 then raise exception 'ein anderer Bot-Schlüssel muss eine andere Kennung bekommen'; end if;
  if b1 <> (select account from public.xchange_plans(k2, ids) where discord_id = '444444444444444444') then
    raise exception 'auch mit dem zweiten Schlüssel muss die Kennung je Konto gleich sein';
  end if;
  if a1 = (select account from public.xchange_plans(k1, ids) where discord_id = '111111111111111111') is not true then
    raise exception 'die Kennung muss zwischen zwei Abfragen gleich bleiben';
  end if;
  if exists (select 1 from public.xchange_plans(k1, ids) where account like '%00000000-0000-0000-0000%') then
    raise exception 'die Konto-Kennung darf die user_id nicht enthalten';
  end if;
end $$;

-- Die gespiegelten App-Verknüpfungen sind für anon nicht lesbar
do $$
begin
  perform * from public.xchange_app_links;
  raise exception 'xchange_app_links darf für anon nicht lesbar sein';
exception when insufficient_privilege then null;
end $$;

-- Falscher, zu kurzer oder fehlender Schlüssel: kein Zugriff
do $$
declare k text;
begin
  foreach k in array array['falscher-schluessel-mit-mindestens-32-zeichen', 'kurz', ''] loop
    begin
      perform * from public.xchange_plans(k, array['111111111111111111']);
      raise exception 'Schlüssel „%“ hätte abgelehnt werden müssen', k;
    exception when insufficient_privilege then null;
    end;
  end loop;
  begin
    perform * from public.xchange_plans(null, array['111111111111111111']);
    raise exception 'null hätte abgelehnt werden müssen';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Die Schlüsseltabelle selbst ist für anon nicht lesbar
do $$
begin
  perform * from public.xchange_bot_keys;
  raise exception 'xchange_bot_keys darf für anon nicht lesbar sein';
exception when insufficient_privilege then null;
end $$;

-- Mehr als 500 Kennungen werden abgelehnt
do $$
begin
  perform * from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen',
    (select array_agg(g::text) from generate_series(1, 501) g));
  raise exception 'mehr als 500 Kennungen hätten abgelehnt werden müssen';
exception when invalid_parameter_value then null;
end $$;

reset role;
\echo xchange_plans: alle Prüfungen bestanden
