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
create table public.profiles(
  id uuid primary key,
  plan text not null default 'Free',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  banned boolean not null default false,
  banned_until timestamptz
);
-- wie in 20261103180000_website_ban.sql
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;
revoke execute on function public.ban_active(boolean, timestamptz) from public;
grant execute on function public.ban_active(boolean, timestamptz) to anon, authenticated;
-- Nur für den Test, nicht in der Migration: Eine frische Datenbank hat pgcrypto noch nicht. Die Migration
-- setzt pgcrypto im Schema extensions voraus (extensions.gen_random_bytes, extensions.hmac).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

\i supabase/migrations/20261121120000_xchange_plans.sql
\i supabase/migrations/20261122120000_xchange_app_links.sql

-- Die Bot-Schlüssel gibt es schon, bevor die Spalte account_salt dazukommt (wie im Bestand).
insert into public.xchange_bot_keys (key_hash, label)
values (encode(sha256(convert_to('test-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test'),
       (encode(sha256(convert_to('zweiter-schluessel-mit-mindestens-32-zeichen', 'UTF8')), 'hex'), 'test2');

\i supabase/migrations/20261202140000_xchange_plans_account.sql

-- Bestehende Zeilen haben je ein eigenes Salz mit 32 Byte; ein zweiter Lauf der Migration lässt es stehen
do $$
declare n int; d int; l int;
begin
  select count(*), count(distinct account_salt), min(length(account_salt)) into n, d, l from public.xchange_bot_keys;
  if n <> 2 or d <> 2 or l <> 32 then
    raise exception 'erwartet 2 Zeilen mit 2 verschiedenen Salzen zu 32 Byte, bekommen %/%/%', n, d, l;
  end if;
end $$;
create temp table salz_vorher as select key_hash, account_salt from public.xchange_bot_keys;
\i supabase/migrations/20261202140000_xchange_plans_account.sql
do $$
begin
  if exists (select 1 from public.xchange_bot_keys k join salz_vorher v using (key_hash)
              where k.account_salt <> v.account_salt) then
    raise exception 'ein zweiter Lauf der Migration darf das Salz nicht neu erzeugen';
  end if;
end $$;
drop table salz_vorher;

insert into public.profiles (id, plan, status) values
  ('00000000-0000-0000-0000-000000000001', 'Pro', 'approved'),
  ('00000000-0000-0000-0000-000000000002', 'Free', 'approved'),
  ('00000000-0000-0000-0000-000000000003', 'Ultra', 'approved'),
  ('00000000-0000-0000-0000-000000000004', 'Plus', 'approved'),
  ('00000000-0000-0000-0000-000000000005', 'Pro', 'pending'),
  ('00000000-0000-0000-0000-000000000006', 'Plus', 'rejected');
-- gesperrt (dauerhaft), gesperrt bis morgen, Sperre seit gestern abgelaufen
insert into public.profiles (id, plan, status, banned, banned_until) values
  ('00000000-0000-0000-0000-000000000007', 'Ultra', 'approved', true, null),
  ('00000000-0000-0000-0000-000000000008', 'Pro', 'approved', true, now() + interval '1 day'),
  ('00000000-0000-0000-0000-000000000009', 'Plus', 'approved', true, now() - interval '1 day');
insert into auth.identities values
  ('discord', '111111111111111111', '00000000-0000-0000-0000-000000000001'),
  ('discord', '222222222222222222', '00000000-0000-0000-0000-000000000002'),
  ('google',  '333333333333333333', '00000000-0000-0000-0000-000000000003'),
  ('discord', '666666666666666666', '00000000-0000-0000-0000-000000000005'),
  ('discord', '888888888888888888', '00000000-0000-0000-0000-000000000007'),
  ('discord', '101010101010101010', '00000000-0000-0000-0000-000000000009');
-- Creator (Xchange-Creator-Team, nicht käuflich, Migration 20261209120000_creator_tarif.sql): kommt wie jeder Tarif an
insert into public.profiles (id, plan, status) values ('00000000-0000-0000-0000-000000000010', 'Creator', 'approved');
insert into auth.identities values ('discord', '121212121212121212', '00000000-0000-0000-0000-000000000010');
-- App-Verknüpfungen: Konto 1 hat einen zweiten Discord-Account, Konto 3 nur die App,
-- und 222… ist bei Konto 2 (Website) und Konto 4 (App) eingetragen.
insert into public.xchange_app_links (profile_id, discord_id) values
  ('00000000-0000-0000-0000-000000000001', '444444444444444444'),
  ('00000000-0000-0000-0000-000000000003', '555555555555555555'),
  ('00000000-0000-0000-0000-000000000004', '222222222222222222'),
  ('00000000-0000-0000-0000-000000000006', '777777777777777777'),
  ('00000000-0000-0000-0000-000000000008', '999999999999999990');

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
  select plan into p from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen', array['121212121212121212']);
  if p is distinct from 'Creator' then raise exception 'erwartet Creator, bekommen %', p; end if;
end $$;

-- Konto-Kennung: gleich für zwei Discord-Accounts desselben Kontos, verschieden je Konto
-- und je Bot-Schlüssel, nie die user_id; je Discord-Kennung eine Zeile, Website vor App
do $$
declare
  k1 constant text := 'test-schluessel-mit-mindestens-32-zeichen';
  k2 constant text := 'zweiter-schluessel-mit-mindestens-32-zeichen';
  ids constant text[] := array['111111111111111111', '222222222222222222', '444444444444444444', '555555555555555555'];
  a1 text; a2 text; a4 text; a5 text; b1 text; b2 text; n int; p text;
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
  select account into b2 from public.xchange_plans(k2, ids) where discord_id = '222222222222222222';
  if a1 !~ '^[0-9a-f]{64}$' then raise exception 'Konto-Kennung hat nicht die Form eines SHA-256: %', a1; end if;
  if a1 <> a4 then raise exception 'zwei Discord-Accounts desselben Kontos brauchen dieselbe Kennung'; end if;
  if a1 = a2 or a1 = a5 or a2 = a5 then raise exception 'verschiedene Konten brauchen verschiedene Kennungen'; end if;
  if p <> 'Free' then raise exception 'Website-Verknüpfung muss vor der App gelten, bekommen %', p; end if;
  if a1 = b1 or a2 = b2 then raise exception 'ein anderer Bot-Schlüssel muss eine andere Kennung bekommen'; end if;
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

-- Gesperrt oder nicht freigegeben: keine Konto-Kennung, Tarif unverändert.
-- Eine abgelaufene Sperre zählt nicht mehr.
do $$
declare
  k1 constant text := 'test-schluessel-mit-mindestens-32-zeichen';
  r record; n int := 0;
begin
  for r in
    select v.did, v.pl, v.hat, x.discord_id, x.plan, x.account
      from (values ('666666666666666666', 'Pro',   false),  -- pending
                   ('777777777777777777', 'Plus',  false),  -- rejected (App)
                   ('888888888888888888', 'Ultra', false),  -- dauerhaft gesperrt
                   ('999999999999999990', 'Pro',   false),  -- gesperrt bis morgen (App)
                   ('101010101010101010', 'Plus',  true),   -- Sperre abgelaufen
                   ('111111111111111111', 'Pro',   true)) v(did, pl, hat)
      left join public.xchange_plans(k1, array['666666666666666666', '777777777777777777', '888888888888888888',
        '999999999999999990', '101010101010101010', '111111111111111111']) x on x.discord_id = v.did
  loop
    n := n + 1;
    if r.discord_id is null then raise exception 'Zeile für % fehlt', r.did; end if;
    if r.plan <> r.pl then raise exception 'Tarif für %: erwartet %, bekommen %', r.did, r.pl, r.plan; end if;
    if (r.account is not null) <> r.hat then
      raise exception 'Konto-Kennung für %: erwartet %, bekommen %', r.did,
        case when r.hat then 'eine Kennung' else 'null' end, coalesce(r.account, 'null');
    end if;
  end loop;
  if n <> 6 then raise exception 'erwartet 6 geprüfte Zeilen, bekommen %', n; end if;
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

-- Die Schlüsseltabelle selbst ist für anon nicht lesbar, auch nicht nur das Salz
do $$
begin
  perform * from public.xchange_bot_keys;
  raise exception 'xchange_bot_keys darf für anon nicht lesbar sein';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform account_salt from public.xchange_bot_keys;
  raise exception 'account_salt darf für anon nicht lesbar sein';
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

-- Die Konto-Kennung ist nicht aus dem ableitbar, was der Bot kennt (Schlüssel, key_hash) und was öffentlich
-- ist (Profil-Kennung). Als Eigentümer, weil anon im Testaufbau das Schema extensions nicht benutzen darf –
-- die Abfrage selbst lief oben als anon, sie braucht dieses Recht also nicht.
do $$
declare
  k1 constant text := 'test-schluessel-mit-mindestens-32-zeichen';
  a1 text;
begin
  select account into a1 from public.xchange_plans(k1, array['111111111111111111']);
  if a1 is null then raise exception 'Konto-Kennung fehlt'; end if;
  if a1 in (
    encode(sha256(convert_to('00000000-0000-0000-0000-000000000001:' || encode(sha256(convert_to(k1, 'UTF8')), 'hex'), 'UTF8')), 'hex'),
    encode(sha256(convert_to('00000000-0000-0000-0000-000000000001:' || k1, 'UTF8')), 'hex'),
    encode(sha256(convert_to('00000000-0000-0000-0000-000000000001', 'UTF8')), 'hex'),
    encode(extensions.hmac(convert_to('00000000-0000-0000-0000-000000000001', 'UTF8'), convert_to(k1, 'UTF8'), 'sha256'), 'hex'),
    encode(extensions.hmac(convert_to('00000000-0000-0000-0000-000000000001', 'UTF8'),
                           decode(encode(sha256(convert_to(k1, 'UTF8')), 'hex'), 'hex'), 'sha256'), 'hex'),
    encode(extensions.hmac(convert_to('00000000-0000-0000-0000-000000000001', 'UTF8'),
                           convert_to(encode(sha256(convert_to(k1, 'UTF8')), 'hex'), 'UTF8'), 'sha256'), 'hex')
  ) then
    raise exception 'die Konto-Kennung darf sich nicht aus Profil-Kennung und Bot-Schlüssel berechnen lassen';
  end if;
  -- Sie ist genau der HMAC mit dem Salz dieses Schlüssels
  if a1 <> (select encode(extensions.hmac(convert_to('00000000-0000-0000-0000-000000000001', 'UTF8'), k.account_salt, 'sha256'), 'hex')
              from public.xchange_bot_keys k where k.label = 'test') then
    raise exception 'die Konto-Kennung muss der HMAC der Profil-Kennung mit dem Salz des Schlüssels sein';
  end if;
end $$;

-- Auch mit Konto (authenticated): Abfrage geht, Schlüsseltabelle und Salz bleiben gesperrt
set role authenticated;
do $$
begin
  if (select count(*) from public.xchange_plans('test-schluessel-mit-mindestens-32-zeichen', array['111111111111111111'])) <> 1 then
    raise exception 'authenticated: erwartet 1 Treffer';
  end if;
  begin
    perform account_salt from public.xchange_bot_keys;
    raise exception 'account_salt darf für authenticated nicht lesbar sein';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Kein Spaltenrecht auf das Salz, für niemanden außer dem Eigentümer
do $$
begin
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'xchange_bot_keys'
                and grantee <> (select tableowner from pg_tables where schemaname = 'public' and tablename = 'xchange_bot_keys')) then
    raise exception 'xchange_bot_keys hat Rechte für andere Rollen als den Eigentümer';
  end if;
end $$;

\echo xchange_plans: alle Prüfungen bestanden
