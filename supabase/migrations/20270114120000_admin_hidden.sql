-- Admins blenden eine Mitgliedskarte bzw. Profilseite dauerhaft aus.
--
-- Bisher: member_cards_public() (20261107200000_cards_always_public.sql, mit Altersgrenze aus
-- 20261113140000_age_gate_publishing.sql) setzte bei jedem Speichern is_public := handle is not null. Ein Admin
-- konnte is_public = false setzen, aber nur bis zum nächsten Speichern: save_my_page*, service_member_save_page*
-- des App-Servers, ein direkter Service-PATCH (minorReset.ts) und alles andere machten die Karte wieder sichtbar.
--
-- Neu:
-- • Spalte waitlist_cards.admin_hidden (Standard false). Der Trigger rechnet
--   is_public := age_ok(user_id) and handle is not null and not admin_hidden – bei jedem Schreiben, egal von wem.
-- • Ein- und Ausblenden nur über admin_set_card_hidden(p_card, p_hidden) mit is_admin()-Prüfung (Admin-Seite →
--   Karten → Wunsch-Link). Der Trigger deutet ein direktes is_public = false eines Admins NICHT mehr als
--   Ausblenden: admin_design_unlock() schreibt nach dem Zurücknehmen eines Designs is_public = false als Admin,
--   und auch save_my_card einer Admin-Karte schreibt is_public – beides hätte sonst Karten dauerhaft versteckt,
--   die nie ein Admin ausblenden wollte.
-- • Schutz: Mitglieder und anon können admin_hidden weder direkt (keine Spaltenrechte) noch über SECURITY-DEFINER-
--   Funktionen ändern (der Trigger setzt bei anon/authenticated ohne is_admin() den alten Wert zurück, bei INSERT
--   false). Service Role und Datenbank-Eigentümer dürfen.
-- • Kontosperren nutzen dieses Feld nicht: Sie stehen in profiles.banned / banned_until (block_banned_card_writes,
--   Lesefunktionen); is_public bleibt dabei unverändert.
-- • Übernahme: is_public = false mit Wunsch-Link hat zwei Ursachen – ein Admin hat ausgeblendet, ODER die Karte
--   wurde zuletzt gespeichert, als age_ok() noch false war (Geburtsdatum fehlte bzw. unter 16), und wartet auf das
--   nächste Speichern. Nur der erste Fall wird admin_hidden: Die Karte muss JETZT age_ok sein und es auch beim
--   letzten Speichern (updated_at) gewesen sein – Bestandskonto ohne Geburtsdatum oder ein Geburtsdatum, das vor
--   dem Speichern eingetragen war und da schon 16 Jahre zurücklag. Im Zweifel bleibt die Karte NICHT ausgeblendet
--   (altes Verhalten: sichtbar beim nächsten Speichern). Produktion am 09.12.2026: 3 Karten is_public = false mit
--   Wunsch-Link, alle drei vor dem Geburtsdatum gespeichert (Altersgrenze) – die Übernahme trifft keine.
--
-- Nach 20261113140000_age_gate_publishing.sql ausführen. Darf mehrfach laufen. Test: tests/admin_hidden.sql
begin;

do $$ begin
  if to_regprocedure('public.age_ok(uuid)') is null or to_regprocedure('public.is_admin()') is null then
    raise exception 'Voraussetzungen fehlen: erst 20261113140000_age_gate_publishing.sql einspielen';
  end if;
end $$;

alter table public.waitlist_cards add column if not exists admin_hidden boolean not null default false;
revoke insert (admin_hidden), update (admin_hidden) on public.waitlist_cards from public, anon, authenticated;

create or replace function public.member_cards_public()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- admin_hidden ändern nur Admins (über admin_set_card_hidden), die Service Role und der Eigentümer.
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.admin_hidden := false;
    else
      new.admin_hidden := old.admin_hidden;
    end if;
  end if;
  -- Ohne Geburtsdatum ab 16 bleibt die Karte unsichtbar (20261113140000_age_gate_publishing.sql). Gespeichert wird
  -- sie trotzdem; sobald das Datum nachgetragen ist, geht sie beim nächsten Speichern von selbst online.
  -- Karten ohne Konto (user_id is null) fallen ebenfalls hierunter.
  if not public.age_ok(new.user_id) then
    new.is_public := false;
    return new;
  end if;
  -- Sonst: öffentlich mit Wunsch-Link, außer ein Admin hat die Karte ausgeblendet. Ein direkt geschriebenes
  -- is_public zählt nicht.
  new.is_public := new.handle is not null and not new.admin_hidden;
  return new;
end;
$$;
drop trigger if exists member_cards_public on public.waitlist_cards;
create trigger member_cards_public before insert or update on public.waitlist_cards
  for each row execute function public.member_cards_public();

-- Admin blendet eine Karte aus (p_hidden = true) oder wieder ein (false). Antwort: id, is_public, admin_hidden.
create or replace function public.admin_set_card_hidden(p_card bigint, p_hidden boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_hidden is null then
    raise exception 'hidden missing' using errcode = '22023';
  end if;
  update public.waitlist_cards c set admin_hidden = p_hidden
   where c.id = p_card
  returning jsonb_build_object('id', c.id, 'is_public', c.is_public, 'admin_hidden', c.admin_hidden) into v;
  if v is null then
    raise exception 'card not found' using errcode = 'P0002';
  end if;
  return v;
end;
$$;
revoke all on function public.admin_set_card_hidden(bigint, boolean) from public, anon;
grant execute on function public.admin_set_card_hidden(bigint, boolean) to authenticated;

-- Übernahme der bisher von Admins ausgeblendeten Karten (siehe Kopf). Läuft ohne auth.role(): der Schutz im Trigger
-- greift nicht, age_ok ist laut Bedingung true, is_public bleibt false.
update public.waitlist_cards c set admin_hidden = true
 where not c.admin_hidden and not c.is_public and c.handle is not null
   and public.age_ok(c.user_id)
   and case
     when exists (select 1 from public.member_birthdates b where b.id = c.user_id)
       then exists (select 1 from public.member_birthdates b where b.id = c.user_id
                     and b.set_at <= c.updated_at
                     and b.birthdate <= (c.updated_at::date - interval '16 years')::date)
     else exists (select 1 from public.profiles p where p.id = c.user_id and p.created_at < public.age_check_start())
   end;

commit;
