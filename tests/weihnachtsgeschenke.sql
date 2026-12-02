-- Weihnachtsgeschenke: ein Geschenk pro Konto (Migration 20261206120000_weihnachtsgeschenke.sql).
-- Nur in einer separaten leeren lokalen Datenbank ausführen.
-- Start aus dem Projektordner: psql -v ON_ERROR_STOP=1 -d TESTDATENBANK -f tests/weihnachtsgeschenke.sql
-- Erwartete letzte Ausgabe: weihnachtsgeschenke ok
\set ON_ERROR_STOP on

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

-- ---------- Nachgebildet: auth.*, profiles, ban_active ----------
create schema auth;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz);
create table auth.identities(provider text, provider_id text, user_id uuid);
-- Wie Supabase: Claims aus request.jwt.claims.
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table public.profiles(
  id uuid primary key,
  plan text not null default 'Free',
  is_admin boolean not null default false,
  banned boolean not null default false,
  banned_until timestamptz
);
create function public.ban_active(p_banned boolean, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_banned, false) and (p_until is null or p_until > now());
$$;

-- Wie Supabase: neue Tabellen und Funktionen in public bekommen von selbst Rechte für anon und authenticated.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;

\i supabase/migrations/20261206120000_weihnachtsgeschenke.sql
\i supabase/migrations/20261206120000_weihnachtsgeschenke.sql

-- a: bestätigt, Free         b: Pro (bezahlt)          c: Admin mit Free      d: E-Mail unbestätigt
-- e: nur Google (unbestätigt, aber Anbieter)            f: gesperrt            g: Sperre abgelaufen
-- h: für den Ablauf          i: Tarif 'Start' (= Free) j: ohne Profilzeile
-- k: Handy, Nummer unbestätigt                         l: Handy, Nummer bestätigt
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.org', now()),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.org', now()),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.org', now()),
  ('00000000-0000-0000-0000-00000000000d', 'd@example.org', null),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.org', null),
  ('00000000-0000-0000-0000-00000000000f', 'f@example.org', now()),
  ('00000000-0000-0000-0000-000000000010', 'g@example.org', now()),
  ('00000000-0000-0000-0000-000000000011', 'h@example.org', now()),
  ('00000000-0000-0000-0000-000000000012', 'i@example.org', now()),
  ('00000000-0000-0000-0000-000000000013', 'j@example.org', now());
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-000000000014', '491510000001', null),
  ('00000000-0000-0000-0000-000000000015', '491510000002', now());
insert into auth.identities (provider, provider_id, user_id) values
  ('email',  'd@example.org', '00000000-0000-0000-0000-00000000000d'),
  ('google', '1234567890',    '00000000-0000-0000-0000-00000000000e'),
  ('phone',  '491510000001',  '00000000-0000-0000-0000-000000000014'),
  ('phone',  '491510000002',  '00000000-0000-0000-0000-000000000015');
insert into public.profiles (id, plan, is_admin, banned, banned_until) values
  ('00000000-0000-0000-0000-00000000000a', 'Free',  false, false, null),
  ('00000000-0000-0000-0000-00000000000b', 'Pro',   false, false, null),
  ('00000000-0000-0000-0000-00000000000c', 'Free',  true,  false, null),
  ('00000000-0000-0000-0000-00000000000d', 'Free',  false, false, null),
  ('00000000-0000-0000-0000-00000000000e', 'Free',  false, false, null),
  ('00000000-0000-0000-0000-00000000000f', 'Free',  false, true,  null),
  ('00000000-0000-0000-0000-000000000010', 'Free',  false, true,  now() - interval '1 day'),
  ('00000000-0000-0000-0000-000000000011', 'Free',  false, false, null),
  ('00000000-0000-0000-0000-000000000012', 'Start', false, false, null);

create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FEHLER: %', msg; end if; end $$;
-- Als Mitglied p_user (null = ohne sub) aufrufen; Rolle authenticated
create function pg_temp.als(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', coalesce(jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, '{}'), false);
  set role authenticated;
end $$;
create function pg_temp.get(p_user text) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform pg_temp.als(p_user);
  v := public.get_my_xmas_gift();
  reset role;
  return v;
end $$;
create function pg_temp.claim(p_user text, p_gift int) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform pg_temp.als(p_user);
  v := public.claim_xmas_gift(p_gift);
  reset role;
  return v;
end $$;

-- ---------- 1) anon darf nichts ----------
do $$
begin
  set local role anon;
  begin
    perform public.get_my_xmas_gift();
    raise exception 'FEHLER: anon darf get_my_xmas_gift';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.claim_xmas_gift(0);
    raise exception 'FEHLER: anon darf claim_xmas_gift';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.xmas_gift_claims;
    raise exception 'FEHLER: anon liest xmas_gift_claims';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- 2) Öffnen und Zweitklick ----------
do $$
declare v jsonb; w jsonb; x jsonb;
begin
  v := pg_temp.get('00000000-0000-0000-0000-00000000000a');
  perform pg_temp.check(v ->> 'state' = 'open', 'a sollte open sein: ' || v::text);
  perform pg_temp.check(v -> 'gift' = 'null'::jsonb and v -> 'percent' = 'null'::jsonb and v -> 'claimed_at' = 'null'::jsonb, 'a: gift/percent/claimed_at sollten null sein: ' || v::text);
  perform pg_temp.check((v ->> 'ends_at')::timestamptz = timestamptz '2026-12-24 22:59:59+00', 'ends_at falsch: ' || v::text);
  perform pg_temp.check(v -> 'over' = 'false'::jsonb and v -> 'paid' = 'false'::jsonb, 'a: over/paid falsch: ' || v::text);

  w := pg_temp.claim('00000000-0000-0000-0000-00000000000a', 2);
  perform pg_temp.check(w ->> 'state' = 'claimed', 'a: claim sollte claimed liefern: ' || w::text);
  perform pg_temp.check((w ->> 'gift')::int = 2, 'a: gift sollte 2 sein: ' || w::text);
  perform pg_temp.check((w ->> 'percent')::int in (10, 15, 20, 25), 'a: percent ungültig: ' || w::text);
  perform pg_temp.check(w ->> 'claimed_at' is not null, 'a: claimed_at fehlt');

  -- Zweitklick auf ein anderes Geschenk: unverändert
  x := pg_temp.claim('00000000-0000-0000-0000-00000000000a', 0);
  perform pg_temp.check(x = w, 'a: Zweitklick änderte das Ergebnis: ' || x::text || ' statt ' || w::text);
  x := pg_temp.get('00000000-0000-0000-0000-00000000000a');
  perform pg_temp.check(x = w, 'a: get nach claim weicht ab: ' || x::text);
  perform pg_temp.check((select count(*) from public.xmas_gift_claims where user_id = '00000000-0000-0000-0000-00000000000a') = 1, 'a: nicht genau eine Zeile');
end $$;

-- ---------- 3) Abgewiesen: bezahlt, Admin, unbestätigt, gesperrt ----------
do $$
declare v jsonb; r record;
begin
  for r in select * from (values
      ('00000000-0000-0000-0000-00000000000b', 'paid'),
      ('00000000-0000-0000-0000-00000000000c', 'paid'),
      ('00000000-0000-0000-0000-00000000000d', 'unconfirmed'),
      ('00000000-0000-0000-0000-000000000014', 'unconfirmed'),
      ('00000000-0000-0000-0000-00000000000f', 'banned')) t(u, s) loop
    v := pg_temp.get(r.u);
    perform pg_temp.check(v ->> 'state' = r.s, r.u || ': get sollte ' || r.s || ' sein: ' || v::text);
    v := pg_temp.claim(r.u, 1);
    perform pg_temp.check(v ->> 'state' = r.s, r.u || ': claim sollte ' || r.s || ' sein: ' || v::text);
    perform pg_temp.check(v -> 'gift' = 'null'::jsonb and v -> 'percent' = 'null'::jsonb, r.u || ': Geschenk verraten');
    perform pg_temp.check(not exists (select 1 from public.xmas_gift_claims where user_id = r.u::uuid), r.u || ': Zeile angelegt');
  end loop;
  v := pg_temp.get('00000000-0000-0000-0000-00000000000b');
  perform pg_temp.check(v -> 'paid' = 'true'::jsonb, 'b: paid sollte true sein');
end $$;

-- ---------- 4) Zugelassen: Google ohne bestätigte Adresse, abgelaufene Sperre, Tarif 'Start', ohne Profil, Handy bestätigt ----------
do $$
declare v jsonb; u text;
begin
  foreach u in array array['00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000010',
                           '00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000013',
                           '00000000-0000-0000-0000-000000000015'] loop
    v := pg_temp.claim(u, 3);
    perform pg_temp.check(v ->> 'state' = 'claimed' and (v ->> 'gift')::int = 3, u || ': sollte öffnen dürfen: ' || v::text);
  end loop;
end $$;

-- ---------- 5) Ungültiges Geschenk, ohne Anmeldung ----------
do $$
declare g int;
begin
  foreach g in array array[-1, 4, null] loop
    begin
      perform pg_temp.claim('00000000-0000-0000-0000-000000000011', g);
      raise exception 'FEHLER: Geschenk % angenommen', coalesce(g::text, 'null');
    exception when invalid_parameter_value then reset role;
    end;
  end loop;
  perform pg_temp.check(not exists (select 1 from public.xmas_gift_claims where user_id = '00000000-0000-0000-0000-000000000011'), 'h: Zeile trotz Fehler');
  begin
    perform pg_temp.claim(null, 1);
    raise exception 'FEHLER: claim ohne auth.uid() angenommen';
  exception when insufficient_privilege then reset role;
  end;
  begin
    perform pg_temp.get(null);
    raise exception 'FEHLER: get ohne auth.uid() angenommen';
  exception when insufficient_privilege then reset role;
  end;
end $$;

-- ---------- 6) Direkter Tabellenzugriff und interne Funktionen für authenticated verboten ----------
do $$
begin
  perform pg_temp.als('00000000-0000-0000-0000-00000000000a');
  begin
    perform 1 from public.xmas_gift_claims;
    raise exception 'FEHLER: authenticated liest xmas_gift_claims';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.xmas_gift_claims (user_id, gift, percent) values ('00000000-0000-0000-0000-000000000011', 0, 25);
    raise exception 'FEHLER: authenticated schreibt xmas_gift_claims';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.xmas_gift_claims set percent = 25;
    raise exception 'FEHLER: authenticated ändert xmas_gift_claims';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.xmas_gift_claim('00000000-0000-0000-0000-000000000011', 0, now());
    raise exception 'FEHLER: authenticated ruft xmas_gift_claim auf';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.xmas_gift_state('00000000-0000-0000-0000-00000000000b', now());
    raise exception 'FEHLER: authenticated ruft xmas_gift_state auf';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;

-- ---------- 7) Ablauf (Zeit über die internen Funktionen) ----------
do $$
declare v jsonb;
begin
  -- Eine Sekunde nach Ende: nichts mehr öffnen
  v := public.xmas_gift_claim('00000000-0000-0000-0000-000000000011', 1, timestamptz '2026-12-24 23:00:00+00');
  perform pg_temp.check(v ->> 'state' = 'over' and v -> 'over' = 'true'::jsonb, 'h: nach Ablauf sollte over sein: ' || v::text);
  perform pg_temp.check(not exists (select 1 from public.xmas_gift_claims where user_id = '00000000-0000-0000-0000-000000000011'), 'h: Zeile nach Ablauf');
  -- 24.12., 23:59:59 Berlin: geht noch
  v := public.xmas_gift_claim('00000000-0000-0000-0000-000000000011', 1, timestamptz '2026-12-24 23:59:59+01');
  perform pg_temp.check(v ->> 'state' = 'claimed' and v -> 'over' = 'false'::jsonb, 'h: letzte Sekunde sollte gehen: ' || v::text);
  -- Wer geöffnet hat, bleibt nach Ablauf claimed, dazu over = true
  v := public.xmas_gift_state('00000000-0000-0000-0000-00000000000a', timestamptz '2027-01-02 12:00:00+00');
  perform pg_temp.check(v ->> 'state' = 'claimed' and v -> 'over' = 'true'::jsonb and v ->> 'percent' is not null, 'a: nach Ablauf sollte claimed + over sein: ' || v::text);
  -- Bezahlter Tarif nach dem Öffnen: claimed bleibt, paid = true
  update public.profiles set plan = 'Plus' where id = '00000000-0000-0000-0000-00000000000a';
  v := pg_temp.get('00000000-0000-0000-0000-00000000000a');
  perform pg_temp.check(v ->> 'state' = 'claimed' and v -> 'paid' = 'true'::jsonb, 'a: nach Bezahlen sollte claimed + paid sein: ' || v::text);
end $$;

-- ---------- 8) Würfel: alle vier Werte kommen vor, nur diese ----------
do $$
declare n int;
begin
  insert into auth.users (id, email_confirmed_at) select gen_random_uuid(), now() from generate_series(1, 400);
  perform public.xmas_gift_claim(u.id, 0, timestamptz '2026-12-10 12:00:00+00')
     from auth.users u where u.email is null and u.phone is null;
  select count(distinct percent) into n from public.xmas_gift_claims;
  perform pg_temp.check(n = 4, 'nicht alle vier Prozentwerte gewürfelt: ' || n);
  perform pg_temp.check(not exists (select 1 from public.xmas_gift_claims where percent not in (10, 15, 20, 25)), 'ungültiger Prozentwert');
end $$;

\echo 'weihnachtsgeschenke ok'
