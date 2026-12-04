-- Einladungsprogramm: neue Grenze. Statt höchstens 4 Einladungen in 3 Monaten (gleitend) gilt jetzt:
-- höchstens 10 Einladungen je Werbende:r pro Kalendermonat (UTC). Am 1. des Monats (00:00 UTC) beginnt die Zählung neu.
-- claim_referral und get_my_invites werden neu definiert; alles andere ist unverändert wie in
-- 20261107220000_member_invites.sql (Tabelle, Policies, Rückgabewerte, Rechte).
-- Nach 20261123120000_xchange_card_handle.sql; Läuft als Transaktion.
begin;

-- Einladung einlösen: die eingeladene Person (neu, E-Mail bestätigt) meldet den Link-Namen.
-- Rückgabe: 'ok', 'already' (schon eingelöst), 'unconfirmed' (E-Mail noch nicht bestätigt – später erneut versuchen),
-- 'old' (Konto ist älter als 7 Tage), 'self', 'limit' (Werbende:r hat im laufenden Monat schon 10 Einladungen) oder 'unknown' (kein solches Mitglied).
create or replace function public.claim_referral(p_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_handle  text := lower(trim(coalesce(p_handle, '')));
  v_created timestamptz;
  v_ref     uuid;
begin
  if v_uid is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'Bitte bestätige zuerst deinen 2FA-Code.' using errcode = '42501'; end if;
  if v_handle !~ '^[a-z0-9][a-z0-9_-]{2,19}$' then return 'unknown'; end if;
  if exists (select 1 from public.member_referrals where referred_id = v_uid) then return 'already'; end if;
  select created_at into v_created from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_created is null then return 'unconfirmed'; end if;
  if v_created < now() - interval '7 days' then return 'old'; end if;
  select c.user_id into v_ref
    from public.waitlist_cards c join public.profiles p on p.id = c.user_id
   where c.handle = v_handle and c.user_id is not null and not public.ban_active(p.banned, p.banned_until);
  if v_ref is null then return 'unknown'; end if;
  if v_ref = v_uid then return 'self'; end if;
  -- höchstens 10 Einladungen (10 x 7 Tage) pro Werbende:r im laufenden Kalendermonat (UTC); dann bekommt auch die geworbene Person nichts.
  -- Sperre pro Werbende:r bis Transaktionsende, damit parallele Einlösungen nicht gemeinsam über die Grenze zählen.
  perform pg_advisory_xact_lock(hashtextextended('member_referrals:' || v_ref::text, 0));
  if (select count(*) from public.member_referrals
       where referrer_id = v_ref
         and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc') >= 10 then
    return 'limit';
  end if;
  insert into public.member_referrals (referrer_id, referred_id, handle) values (v_ref, v_uid, v_handle)
    on conflict (referred_id) do nothing;
  return 'ok';
end;
$$;
revoke execute on function public.claim_referral(text) from public, anon;
grant execute on function public.claim_referral(text) to authenticated;

-- Eigener Stand: Link-Name, wie viele eingeladen und davon schon gutgeschrieben, und ob man selbst eingeladen wurde.
-- 'recent' = Einladungen im laufenden Kalendermonat (UTC), 'max' = 10,
-- 'next_free' = Beginn des nächsten Monats (UTC), wenn die Grenze erreicht ist, sonst null.
create or replace function public.get_my_invites()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_month timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_next  timestamptz := (date_trunc('month', now() at time zone 'utc') + interval '1 month') at time zone 'utc';
  v_recent bigint;
begin
  if v_uid is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  select count(*) into v_recent from public.member_referrals where referrer_id = v_uid and created_at >= v_month;
  return jsonb_build_object(
    'handle',     (select handle from public.waitlist_cards where user_id = v_uid),
    'invited',    (select count(*) from public.member_referrals where referrer_id = v_uid),
    'recent',     v_recent,
    'max',        10,
    'credited',   (select count(*) from public.member_referrals where referrer_id = v_uid and referrer_credited_at is not null),
    'days',       7 * ((select count(*) from public.member_referrals where referrer_id = v_uid and referrer_credited_at is not null)
                     + (select count(*) from public.member_referrals where referred_id = v_uid and referred_credited_at is not null)),
    'next_free',  case when v_recent >= 10 then v_next end,
    'list',       coalesce((select jsonb_agg(jsonb_build_object('at', r.created_at, 'credited', r.referrer_credited_at is not null) order by r.created_at desc)
                     from (select created_at, referrer_credited_at from public.member_referrals where referrer_id = v_uid order by created_at desc limit 20) r), '[]'::jsonb),
    'invited_by', (select handle from public.member_referrals where referred_id = v_uid),
    'welcome_credited', (select referred_credited_at is not null from public.member_referrals where referred_id = v_uid)
  );
end;
$$;
revoke execute on function public.get_my_invites() from public, anon;
grant execute on function public.get_my_invites() to authenticated;

notify pgrst, 'reload schema';
commit;
