-- Karten-Effekte: ein Effekt pro Xyntal-Karte in waitlist_cards.design.effect, freigeschaltet in Stufen.
-- • card_effects(): die einzige Liste der Effekte mit ihrer Stufe ('free' = immer frei: none, tilt;
--   'profile' = vollständiges Profil: network, aurora; 'invite' = eine eingeladene Person ist dabei: holo, edge).
--   Paid (profiles.is_premium) schaltet alles frei. Abgelehnte oder gesperrte Konten: nur 'free', auch mit Paid.
-- • Profil-Stufe: dieselbe Regel wie das Profil-Set der Profil-Symbole. „Erreicht“ fragt direkt
--   avatar_item_unlocked_by() (20261115120000_avatar_items.sql, Fassung aus 20261208120000_ohne_freischaltung.sql)
--   mit einem Symbol der Stufe 2; die vier Punkte für die Anzeige nutzen dieselben Schwellen
--   (avatar_profile_min) und dieselbe Bereinigung (avatar_blank_chars / avatar_field_filled):
--     headline   „Woran arbeitest du?“  ≥ 10 Zeichen
--     about      „Erzähl mehr“          ≥ 40 Zeichen
--     offer_seek Angebot ODER Suche     ≥ 10 Zeichen
--     link       LinkedIn ODER Website  ≥ 8 Zeichen
-- • Einladungs-Stufe: mindestens eine über member_referrals (20261107220000_member_invites.sql) eingeladene Person
--   ist „dabei“: Konto existiert, E-Mail ODER Telefon bestätigt, nicht abgelehnt, nicht gesperrt, und die Person hat
--   selbst die Profil-Stufe erreicht (dieselbe avatar_item_unlocked_by-Regel). Eingeladene, die erkennbar
--   dieselbe Person sind (gleiche E-Mail ohne +Zusatz, bei Gmail auch ohne Punkte; gleiche Telefonnummer), zählen
--   nicht als dabei. invited zählt alle Einladungen. Selbsteinladung verhindert schon claim_referral / der Tabellen-Check.
-- • private.card_effects_state(uuid): rechnet den Stand eines Kontos (security definer, nur intern, kein RPC).
-- • guard_card_effect: BEFORE INSERT/UPDATE OF design auf waitlist_cards.
--   Schreiber ohne Effekt-Felder (z. B. die Desktop-App, server/src/supabase/ownCard.ts im App-Repo): Fehlt beim
--   UPDATE effect im neuen design, werden effect, fx und still aus dem alten design übernommen, soweit sie im neuen
--   fehlen (nicht, wenn das design dadurch über 1000 Bytes käme). Steht effect im neuen design (Website), gilt es
--   als vollständig: ein fehlendes still heißt dann „Bewegung an“ und wird nicht übernommen.
--   Danach normalisiert der Trigger:
--     effect unbekannt/kein Text → 'none'; fx nur 'soft'|'strong'|'off', sonst wird der Schlüssel entfernt;
--     still nur true, sonst wird der Schlüssel entfernt.
--   Ein GEÄNDERTER effect, der für den Besitzer der Karte (user_id) nicht freigeschaltet ist, wird still auf den
--   bisherigen Effekt zurückgesetzt (Insert: 'none'), der Rest wird gespeichert, keine Exception. Bisheriger Effekt
--   bei Altdaten ohne effect: fx 'soft'/'strong' → 'tilt', sonst 'none'. Ein schon gespeicherter Effekt bleibt bei
--   anderen Änderungen stehen (wie Profil-Symbole). Fehlt effect im neuen design, gilt die Altdaten-Regel (nur
--   none/tilt, beides frei) – dann prüft der Trigger nichts. Würde 'none' das design über 1000 Bytes bringen
--   (Spalten-Check aus 015_public_cards.sql), wird effect stattdessen entfernt.
--   Wie beim Profil-Symbol gilt die Regel für JEDEN Schreibweg (Mitglied, save_my_card, Admin, Service Role):
--   maßgeblich ist immer der Stand des Kontos, dem die Karte gehört; Karten ohne Konto bekommen nur none/tilt.
-- • Altbestand (Abschnitt 6, einmalig, idempotent): Karten, deren gespeicherter effect für den Besitzer nicht
--   freigeschaltet ist (ohne Konto: alles außer none/tilt; auch unbekannte Werte), bekommen den Effekt nach der
--   Altdaten-Regel (fx soft/strong → tilt, sonst none). member_cards_public wird dafür kurz ausgesetzt, damit die
--   Bereinigung is_public nicht neu berechnet.
-- • card_effects_seen: pro Konto, ob der Freischalt-Moment für 'profile' / 'invite' schon gezeigt wurde.
--   Keine Policies, kein Tabellenrecht für anon/authenticated: nur über die Funktionen unten.
-- • RPC my_card_effects() → jsonb (nur authenticated, nur das eigene Konto):
--   { "unlocked": ["none","tilt",...], "premium": bool, "blocked": bool,
--     "profile": { "done": int, "total": 4, "reached": bool,
--                  "missing": [ { "key": "headline"|"about"|"offer_seek"|"link", "label_de": text, "label_en": text,
--                                 "chars_missing": int } ] },
--     "invite":  { "invited": int, "joined": int, "reached": bool },
--     "seen": ["profile","invite"] }
-- • RPC mark_card_effects_seen(p_tier text) → jsonb (seen-Liste wie oben). Merkt nur eine erreichte Stufe
--   ('profile' oder 'invite'); andere Werte → Fehler 22023.
-- Nach 20261115120000_avatar_items.sql UND 20261208120000_ohne_freischaltung.sql (und 20261107220000_member_invites.sql).
-- Läuft als Transaktion, darf mehrfach laufen. MUSS im Supabase SQL Editor laufen, BEVOR das Frontend live geht.
begin;

-- ---------- 1) Sicherheitsnetz ----------
do $$ begin
  if to_regprocedure('public.avatar_items()') is null
     or to_regprocedure('public.avatar_blank_chars()') is null
     or to_regprocedure('public.avatar_profile_min(text)') is null
     or to_regprocedure('public.avatar_field_filled(text, integer)') is null
     or to_regprocedure('public.avatar_item_unlocked_by(text, text, text, text, text, text, text, text)') is null
     or to_regprocedure('public.ban_active(boolean, timestamp with time zone)') is null
     or to_regprocedure('private.member_active(uuid)') is null
     or to_regclass('public.member_referrals') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'waitlist_cards' and column_name = 'design') then
    raise exception 'Voraussetzungen fehlen: erst 20261107220000_member_invites.sql, 20261115120000_avatar_items.sql und 20261208120000_ohne_freischaltung.sql einspielen, dann diese Datei.';
  end if;
end $$;

-- ---------- 2) Die Liste der Effekte (einzige Stelle) ----------
create or replace function public.card_effects()
returns table (effect text, tier text) language sql immutable set search_path = '' as $$
  select v.effect, v.tier from (values
    ('none', 'free'), ('tilt', 'free'),
    ('network', 'profile'), ('aurora', 'profile'),
    ('holo', 'invite'), ('edge', 'invite')
  ) as v(effect, tier);
$$;
revoke execute on function public.card_effects() from public, anon;
grant execute on function public.card_effects() to authenticated;

-- ---------- 3) Interne Helfer (Schema private, kein RPC, nur für die definer-Funktionen) ----------
create schema if not exists private;

-- Länge nach dem Bereinigen der Ränder (wie avatar_field_filled zählt).
create or replace function private.card_clean_len(p text)
returns integer language sql immutable set search_path = '' as $$
  select char_length(btrim(coalesce(p, ''), public.avatar_blank_chars()));
$$;
revoke execute on function private.card_clean_len(text) from public;

-- E-Mail für den Vergleich „dieselbe Person“: klein, ohne +Zusatz, bei Gmail/Googlemail ohne Punkte.
create or replace function private.card_email_key(p_email text)
returns text language sql immutable set search_path = '' as $$
  select case when position('@' in e) > 1 then
           case when split_part(e, '@', 2) in ('gmail.com', 'googlemail.com')
                then replace(regexp_replace(split_part(e, '@', 1), '\+.*$', ''), '.', '') || '@gmail.com'
                else regexp_replace(split_part(e, '@', 1), '\+.*$', '') || '@' || split_part(e, '@', 2) end
         end
  from (select lower(btrim(coalesce(p_email, ''))) as e) x;
$$;
revoke execute on function private.card_email_key(text) from public;

-- Sind zwei Konten erkennbar dieselbe Person? (gleiche E-Mail nach card_email_key oder gleiche Telefonnummer)
create or replace function private.card_same_person(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_a = p_b or exists (
    select 1 from auth.users a, auth.users b
     where a.id = p_a and b.id = p_b
       and ((private.card_email_key(a.email) is not null
             and private.card_email_key(a.email) = private.card_email_key(b.email))
         or (nullif(btrim(coalesce(a.phone, '')), '') is not null
             and btrim(a.phone) = btrim(coalesce(b.phone, '')))));
$$;
revoke execute on function private.card_same_person(uuid, uuid) from public;

-- Stand eines Kontos. Ohne 'seen'. Nur intern; my_card_effects() fragt ihn für das eigene Konto ab.
create or replace function private.card_effects_state(p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p          public.profiles%rowtype;
  v_blocked  boolean := false;
  v_premium  boolean := false;
  v_missing  jsonb := '[]'::jsonb;
  v_done     integer := 0;
  v_profile  boolean := false;
  v_invited  integer := 0;
  v_joined   integer := 0;
  v_invite   boolean := false;
  v_unlocked jsonb;
  v_item     text;
begin
  select * into p from public.profiles where id = p_uid;
  if p_uid is null or not found then
    return jsonb_build_object(
      'unlocked', '["none","tilt"]'::jsonb, 'premium', false, 'blocked', false,
      'profile', jsonb_build_object('done', 0, 'total', 4, 'reached', false, 'missing', '[]'::jsonb),
      'invite', jsonb_build_object('invited', 0, 'joined', 0, 'reached', false));
  end if;

  v_blocked := p.status = 'rejected' or public.ban_active(p.banned, p.banned_until);
  v_premium := coalesce(p.is_premium, false);

  -- Profil: vier Punkte, Schwellen aus avatar_profile_min
  if public.avatar_field_filled(p.headline, public.avatar_profile_min('headline')) then v_done := v_done + 1;
  else v_missing := v_missing || jsonb_build_object('key', 'headline',
         'label_de', 'Woran arbeitest du?', 'label_en', 'What are you working on?',
         'chars_missing', public.avatar_profile_min('headline') - private.card_clean_len(p.headline));
  end if;
  if public.avatar_field_filled(p.about, public.avatar_profile_min('about')) then v_done := v_done + 1;
  else v_missing := v_missing || jsonb_build_object('key', 'about',
         'label_de', 'Erzähl mehr', 'label_en', 'Tell us more',
         'chars_missing', public.avatar_profile_min('about') - private.card_clean_len(p.about));
  end if;
  if public.avatar_field_filled(p.offer, public.avatar_profile_min('offer'))
     or public.avatar_field_filled(p.seek, public.avatar_profile_min('seek')) then v_done := v_done + 1;
  else v_missing := v_missing || jsonb_build_object('key', 'offer_seek',
         'label_de', 'Wobei du helfen kannst oder was du suchst', 'label_en', 'How you can help or what you are looking for',
         'chars_missing', least(public.avatar_profile_min('offer') - private.card_clean_len(p.offer),
                                public.avatar_profile_min('seek') - private.card_clean_len(p.seek)));
  end if;
  if public.avatar_field_filled(p.linkedin, public.avatar_profile_min('linkedin'))
     or public.avatar_field_filled(p.website, public.avatar_profile_min('website')) then v_done := v_done + 1;
  else v_missing := v_missing || jsonb_build_object('key', 'link',
         'label_de', 'LinkedIn oder Website', 'label_en', 'LinkedIn or website',
         'chars_missing', least(public.avatar_profile_min('linkedin') - private.card_clean_len(p.linkedin),
                                public.avatar_profile_min('website') - private.card_clean_len(p.website)));
  end if;
  -- „Erreicht“ genau wie das Profil-Set der Profil-Symbole (Stufe 2)
  select min(a.item) into v_item from public.avatar_items() a where a.tier = 2;
  v_profile := not v_blocked and v_item is not null
    and public.avatar_item_unlocked_by(p.status, p.headline, p.about, p.offer, p.seek, p.linkedin, p.website, v_item);

  -- Einladung: eingeladene Konten (ohne erkennbare Zweitkonten), davon „dabei“
  select count(*), count(*) filter (where (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
                                      and rp.id is not null and rp.status <> 'rejected'
                                      and not public.ban_active(rp.banned, rp.banned_until)
                                      and not private.card_same_person(p_uid, r.referred_id)
                                      and v_item is not null
                                      and public.avatar_item_unlocked_by(rp.status, rp.headline, rp.about, rp.offer,
                                                                         rp.seek, rp.linkedin, rp.website, v_item))
    into v_invited, v_joined
    from public.member_referrals r
    left join auth.users u on u.id = r.referred_id
    left join public.profiles rp on rp.id = r.referred_id
   where r.referrer_id = p_uid;
  v_invite := not v_blocked and v_joined >= 1;

  select coalesce(jsonb_agg(e.effect order by e.ord), '[]'::jsonb) into v_unlocked
    from public.card_effects() with ordinality as e(effect, tier, ord)
   where e.tier = 'free'
      or (not v_blocked and (v_premium
          or (e.tier = 'profile' and v_profile)
          or (e.tier = 'invite' and v_invite)));

  return jsonb_build_object(
    'unlocked', v_unlocked, 'premium', v_premium, 'blocked', v_blocked,
    'profile', jsonb_build_object('done', v_done, 'total', 4, 'reached', v_profile, 'missing', v_missing),
    'invite', jsonb_build_object('invited', v_invited, 'joined', v_joined, 'reached', v_invite));
end;
$$;
revoke execute on function private.card_effects_state(uuid) from public;

-- Effekt aus einem design (auch Altdaten ohne effect): gültiger effect, sonst fx soft/strong → tilt, sonst none.
create or replace function private.card_effect_of(p_design jsonb)
returns text language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(p_design -> 'effect') = 'string'
         and (p_design ->> 'effect') in ('none', 'tilt', 'network', 'aurora', 'holo', 'edge') then p_design ->> 'effect'
    when jsonb_typeof(p_design -> 'fx') = 'string' and (p_design ->> 'fx') in ('soft', 'strong') then 'tilt'
    else 'none' end;
$$;
revoke execute on function private.card_effect_of(jsonb) from public;

-- ---------- 4) Gemerkte Freischalt-Momente ----------
create table if not exists public.card_effects_seen (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  profile_at timestamptz,
  invite_at  timestamptz
);
alter table public.card_effects_seen enable row level security;
revoke all on public.card_effects_seen from anon, authenticated;

-- ---------- 5) Trigger auf waitlist_cards ----------
create or replace function public.guard_card_effect()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_d   jsonb := new.design;
  v_m   jsonb;
  v_eff text;
  v_old text;
begin
  if v_d is null or jsonb_typeof(v_d) <> 'object' then return new; end if;

  -- Schreiber ohne Effekt-Felder (Desktop-App): effect/fx/still aus dem alten design übernehmen
  if tg_op = 'UPDATE' and not (v_d ? 'effect') and jsonb_typeof(old.design) = 'object' then
    v_m := v_d;
    if old.design ? 'effect' then v_m := v_m || jsonb_build_object('effect', old.design -> 'effect'); end if;
    if not (v_m ? 'fx') and old.design ? 'fx' then v_m := v_m || jsonb_build_object('fx', old.design -> 'fx'); end if;
    if not (v_m ? 'still') and old.design ? 'still' then v_m := v_m || jsonb_build_object('still', old.design -> 'still'); end if;
    if octet_length(v_m::text) <= 1000 then v_d := v_m; end if;
  end if;

  -- fx nur soft|strong|off, still nur true – sonst Schlüssel weg (macht design nie länger)
  if v_d ? 'fx' and not (jsonb_typeof(v_d -> 'fx') = 'string' and (v_d ->> 'fx') in ('soft', 'strong', 'off')) then
    v_d := v_d - 'fx';
  end if;
  if v_d ? 'still' and (v_d -> 'still') <> 'true'::jsonb then
    v_d := v_d - 'still';
  end if;

  if v_d ? 'effect' then
    v_eff := case when jsonb_typeof(v_d -> 'effect') = 'string'
                   and exists (select 1 from public.card_effects() c where c.effect = v_d ->> 'effect')
                  then v_d ->> 'effect' else 'none' end;
    v_old := case when tg_op = 'INSERT' then 'none' else private.card_effect_of(old.design) end;
    if v_eff is distinct from v_old
       and not exists (select 1 from public.card_effects() c where c.effect = v_eff and c.tier = 'free')
       and (new.user_id is null
            or not ((private.card_effects_state(new.user_id) -> 'unlocked') ? v_eff)) then
      v_eff := v_old;  -- nicht freigeschaltet: still beim bisherigen Effekt bleiben
    end if;
    v_d := jsonb_set(v_d, '{effect}', to_jsonb(v_eff));
    if octet_length(v_d::text) > 1000 then
      v_d := v_d - 'effect';  -- Altdaten-Regel greift (nur none/tilt)
    end if;
  end if;

  if v_d is distinct from new.design then new.design := v_d; end if;
  return new;
end;
$$;
revoke execute on function public.guard_card_effect() from public, anon, authenticated;

drop trigger if exists waitlist_cards_effect_guard on public.waitlist_cards;
create trigger waitlist_cards_effect_guard before insert or update of design on public.waitlist_cards
  for each row execute function public.guard_card_effect();

-- ---------- 6) Altbestand bereinigen (einmalig, idempotent) ----------
do $$
declare
  v_trg boolean := exists (select 1 from pg_trigger where tgrelid = 'public.waitlist_cards'::regclass
                            and tgname = 'member_cards_public' and tgenabled <> 'D');
begin
  if v_trg then execute 'alter table public.waitlist_cards disable trigger member_cards_public'; end if;
  update public.waitlist_cards c
     set design = jsonb_set(c.design, '{effect}', to_jsonb(private.card_effect_of(c.design - 'effect')))
   where jsonb_typeof(c.design) = 'object' and c.design ? 'effect'
     and not (jsonb_typeof(c.design -> 'effect') = 'string' and (c.design ->> 'effect') in ('none', 'tilt'))
     and (c.user_id is null
          or not ((private.card_effects_state(c.user_id) -> 'unlocked') ? (c.design ->> 'effect')));
  if v_trg then execute 'alter table public.waitlist_cards enable trigger member_cards_public'; end if;
end $$;

-- ---------- 7) RPCs für das eigene Konto ----------
create or replace function public.my_card_effects()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s     public.card_effects_seen%rowtype;
begin
  if v_uid is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  select * into s from public.card_effects_seen where user_id = v_uid;
  return private.card_effects_state(v_uid) || jsonb_build_object('seen',
    to_jsonb(array_remove(array[case when s.profile_at is not null then 'profile' end,
                                case when s.invite_at is not null then 'invite' end], null)));
end;
$$;
revoke execute on function public.my_card_effects() from public, anon;
grant execute on function public.my_card_effects() to authenticated;

create or replace function public.mark_card_effects_seen(p_tier text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_tier  text := lower(btrim(coalesce(p_tier, '')));
  v_state jsonb;
  s       public.card_effects_seen%rowtype;
begin
  if v_uid is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if v_tier not in ('profile', 'invite') then
    raise exception 'Unbekannte Stufe.' using errcode = '22023';
  end if;
  v_state := private.card_effects_state(v_uid);
  -- nur eine erreichte Stufe merken, sonst käme der Moment später nie
  if coalesce((v_state -> v_tier ->> 'reached')::boolean, false) then
    insert into public.card_effects_seen (user_id, profile_at, invite_at)
    values (v_uid, case when v_tier = 'profile' then now() end, case when v_tier = 'invite' then now() end)
    on conflict (user_id) do update set
      profile_at = coalesce(public.card_effects_seen.profile_at, excluded.profile_at),
      invite_at  = coalesce(public.card_effects_seen.invite_at, excluded.invite_at);
  end if;
  select * into s from public.card_effects_seen where user_id = v_uid;
  return to_jsonb(array_remove(array[case when s.profile_at is not null then 'profile' end,
                                     case when s.invite_at is not null then 'invite' end], null));
end;
$$;
revoke execute on function public.mark_card_effects_seen(text) from public, anon;
grant execute on function public.mark_card_effects_seen(text) to authenticated;

notify pgrst, 'reload schema';
commit;
