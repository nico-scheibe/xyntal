-- Weihnachtsgeschenke auf der Startseite: ein Geschenk pro Konto, darin 10, 15, 20 oder 25 % Rabatt.
--
-- WAS: Auf der Startseite stehen vier Geschenke (public/xmas.js, public/xmas-gifts.js). Jedes Konto kann genau EINES
--   öffnen. Beim Öffnen würfelt der Server 10, 15, 20 oder 25 % (gleich wahrscheinlich, egal welches Geschenk) und
--   merkt sich das in public.xmas_gift_claims. Der Rabatt gilt für die ersten 3 Monate eines NEUEN Monatsabos (Plus,
--   Pro, Ultra); abgezogen wird er an der Kasse vom App-Server (eigenes Paket, legt die Coupons selbst an).
--   Öffnen und Einlösen bis 24.12.2026, 23:59 Uhr Berliner Zeit (= 2026-12-24 22:59:59+00).
--
-- WER DARF ÖFFNEN: angemeldet (auth.uid()), E-Mail bestätigt oder Anmeldung über einen Anbieter wie Apple/Google
--   (wie profile_review_problem in 20261105110000_auto_approve_profiles.sql; eine Handy-Identität zählt nur mit
--   phone_confirmed_at), nicht gesperrt
--   (ban_active), noch kein bezahlter Tarif (profiles.plan nicht 'Free'/'Start'/leer; Admins nach profiles.is_admin
--   zählen wie bezahlt). Zahlende verbrauchen ihr Öffnen nicht, sie bekommen nur state 'paid'.
--
-- ANTWORT (beide Funktionen, jsonb):
--   { "state": "claimed" | "open" | "paid" | "unconfirmed" | "banned" | "over",
--     "gift": 0..3 | null, "percent": 10|15|20|25 | null, "claimed_at": timestamptz | null,
--     "ends_at": "2026-12-24T22:59:59+00:00", "over": boolean, "paid": boolean }
--   Reihenfolge: Hat das Konto geöffnet, ist state immer 'claimed' (auch nach Ablauf, dann over = true; auch wenn
--   inzwischen bezahlt wird, dann paid = true). Sonst: 'over' (Aktion vorbei), 'banned', 'paid', 'unconfirmed', 'open'.
--   over = Aktion vorbei (jetzt > ends_at), paid = Konto hat jetzt einen bezahlten Tarif oder ist Admin.
--
-- RECHTE: Tabelle ohne Rechte für anon/authenticated (RLS an, keine Policies). Gelesen und geschrieben wird nur in
--   den security-definer-Funktionen. Rechte auf public.profiles bleiben unverändert (die Profil-Migrationen prüfen
--   sie in ihrer Selbstprüfung); profiles wird nur innerhalb der Funktionen gelesen.
--   get_my_xmas_gift() und claim_xmas_gift(int): nur authenticated.
--   xmas_gift_state(uuid, timestamptz) und xmas_gift_claim(uuid, int, timestamptz): intern, für niemanden
--   ausführbar außer dem Eigentümer (Zeit als Parameter, damit tests/weihnachtsgeschenke.sql den Ablauf prüfen kann).
--
-- Grundlage: public.ban_active (20261103180000_website_ban.sql), profiles.plan (20261107160000_banner_video_limits.sql),
-- profiles.is_admin. Test: tests/weihnachtsgeschenke.sql. Darf mehrfach laufen.

begin;

-- ---------- Tabelle ----------
create table if not exists public.xmas_gift_claims (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  gift       smallint not null check (gift between 0 and 3),
  percent    smallint not null check (percent in (10, 15, 20, 25)),
  claimed_at timestamptz not null default now()
);
alter table public.xmas_gift_claims enable row level security;
revoke all on public.xmas_gift_claims from public, anon, authenticated;

-- ---------- Intern: Zustand eines Kontos zu einem Zeitpunkt ----------
create or replace function public.xmas_gift_state(p_uid uuid, p_now timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_ends constant timestamptz := timestamptz '2026-12-24 22:59:59+00';
  v_over boolean := p_now > v_ends;
  v_claim public.xmas_gift_claims;
  v_plan text;
  v_admin boolean;
  v_banned boolean;
  v_paid boolean;
  v_confirmed boolean;
  v_state text;
begin
  if p_uid is null then
    raise exception 'Nicht angemeldet.' using errcode = '42501';
  end if;
  select * into v_claim from public.xmas_gift_claims c where c.user_id = p_uid;
  select p.plan, p.is_admin, public.ban_active(p.banned, p.banned_until)
    into v_plan, v_admin, v_banned
    from public.profiles p where p.id = p_uid;
  v_paid := coalesce(v_admin, false) or coalesce(nullif(btrim(v_plan), ''), 'Free') not in ('Free', 'Start');
  -- Wie profile_review_problem: E-Mail bestätigt oder Anmeldung über einen Anbieter (Google, Apple usw.).
  -- Eine Handy-Identität (provider 'phone') zählt nur mit bestätigter Nummer (auth.users.phone_confirmed_at).
  v_confirmed := exists (select 1 from auth.users u where u.id = p_uid and u.email_confirmed_at is not null)
              or exists (select 1 from auth.identities i where i.user_id = p_uid and i.provider not in ('email', 'phone'))
              or exists (select 1 from auth.identities i join auth.users u on u.id = i.user_id
                          where i.user_id = p_uid and i.provider = 'phone' and u.phone_confirmed_at is not null);
  v_state := case
    when v_claim.user_id is not null then 'claimed'
    when v_over then 'over'
    when coalesce(v_banned, false) then 'banned'
    when v_paid then 'paid'
    when not v_confirmed then 'unconfirmed'
    else 'open'
  end;
  return jsonb_build_object(
    'state', v_state,
    'gift', v_claim.gift,
    'percent', v_claim.percent,
    'claimed_at', v_claim.claimed_at,
    'ends_at', v_ends,
    'over', v_over,
    'paid', v_paid
  );
end;
$$;
revoke all on function public.xmas_gift_state(uuid, timestamptz) from public, anon, authenticated;

-- ---------- Intern: Geschenk öffnen (würfelt nur, wenn state = 'open') ----------
create or replace function public.xmas_gift_claim(p_uid uuid, p_gift int, p_now timestamptz)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v jsonb;
begin
  if p_uid is null then
    raise exception 'Nicht angemeldet.' using errcode = '42501';
  end if;
  if p_gift is null or p_gift < 0 or p_gift > 3 then
    raise exception 'Ungültiges Geschenk.' using errcode = '22023';
  end if;
  v := public.xmas_gift_state(p_uid, p_now);
  if v ->> 'state' <> 'open' then
    return v;   -- schon geöffnet (unverändert), vorbei, gesperrt, bezahlt oder unbestätigt
  end if;
  -- Gleichzeitige Aufrufe: Nur der erste Eintrag zählt, der zweite tut nichts und liest danach den ersten.
  insert into public.xmas_gift_claims (user_id, gift, percent, claimed_at)
  values (p_uid, p_gift, (array[10, 15, 20, 25])[1 + floor(random() * 4)::int], p_now)
  on conflict (user_id) do nothing;
  return public.xmas_gift_state(p_uid, p_now);
end;
$$;
revoke all on function public.xmas_gift_claim(uuid, int, timestamptz) from public, anon, authenticated;

-- ---------- Für die Website (PostgREST /rpc) ----------
create or replace function public.get_my_xmas_gift()
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return public.xmas_gift_state(auth.uid(), now());
end;
$$;
revoke all on function public.get_my_xmas_gift() from public, anon;
grant execute on function public.get_my_xmas_gift() to authenticated;

create or replace function public.claim_xmas_gift(p_gift int)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return public.xmas_gift_claim(auth.uid(), p_gift, now());
end;
$$;
revoke all on function public.claim_xmas_gift(int) from public, anon;
grant execute on function public.claim_xmas_gift(int) to authenticated;

-- ---------- Selbstprüfung ----------
-- Stimmt der Stand danach nicht, bricht die Migration ab und ändert nichts.
do $$
declare
  r text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.xmas_gift_claims'::regclass) then
    raise exception 'xmas_gift_claims: RLS ist aus';
  end if;
  if exists (select 1 from pg_policy where polrelid = 'public.xmas_gift_claims'::regclass) then
    raise exception 'xmas_gift_claims: es gibt eine Policy, erwartet ist keine';
  end if;
  foreach r in array array['anon', 'authenticated'] loop
    if has_table_privilege(r, 'public.xmas_gift_claims', 'select, insert, update, delete, truncate, references, trigger')
       or has_any_column_privilege(r, 'public.xmas_gift_claims', 'select, insert, update, references') then
      raise exception 'xmas_gift_claims: % hat ein Recht auf die Tabelle', r;
    end if;
    if has_function_privilege(r, 'public.xmas_gift_state(uuid, timestamptz)', 'execute')
       or has_function_privilege(r, 'public.xmas_gift_claim(uuid, int, timestamptz)', 'execute') then
      raise exception 'xmas_gift_*: % darf eine interne Funktion ausführen', r;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.get_my_xmas_gift()', 'execute')
     or has_function_privilege('anon', 'public.claim_xmas_gift(int)', 'execute') then
    raise exception 'xmas_gift: anon darf get_my_xmas_gift/claim_xmas_gift ausführen';
  end if;
  if not has_function_privilege('authenticated', 'public.get_my_xmas_gift()', 'execute')
     or not has_function_privilege('authenticated', 'public.claim_xmas_gift(int)', 'execute') then
    raise exception 'xmas_gift: authenticated darf get_my_xmas_gift/claim_xmas_gift nicht ausführen';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
