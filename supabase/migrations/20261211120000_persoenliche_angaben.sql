-- Persönliche Angaben im Profil (Reiter „Persönliche Angaben“ auf /profil): Vorname, Nachname, Telefon und Adresse.
-- Privat: nur das Mitglied selbst liest und schreibt seine Zeile. Andere Mitglieder, anon und öffentliche Profile
-- sehen nichts davon (eigene Tabelle statt Spalten in public.profiles, die teils öffentlich lesbar sind).
--
-- NEU: public.member_personal (eine Zeile je Konto, user_id = auth.users.id, löscht sich mit dem Konto per cascade).
--   RLS: select/insert/update nur auth.uid() = user_id und public.mfa_ok() (2FA wie bei den anderen Tabellen).
--   Kein delete-Recht: leeren geht über das Formular, endgültig weg ist die Zeile mit dem Konto (delete_my_account).
-- NEU: public.get_my_personal() – die eigene Zeile plus das Geburtsdatum aus public.member_birthdates (das Mitglied
--   liest diese Tabelle sonst nicht). Nur für authenticated, verlangt mfa_ok(). Ändern lässt sich das Datum weiter nur
--   einmal über set_my_birthdate().
--
-- Nach 20261210130000_reserve_kooperationen_handles.sql. Läuft als Transaktion, darf mehrfach laufen.
-- Rückgängig: drop function public.get_my_personal(); drop table public.member_personal;
begin;

do $$ begin
  if to_regclass('public.member_birthdates') is null or to_regprocedure('public.mfa_ok()') is null then
    raise exception 'Voraussetzungen fehlen: erst die Migrationen bis 20261210130000 einspielen, dann diese Datei.';
  end if;
end $$;

create table if not exists public.member_personal (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  first_name    text not null default '' check (char_length(first_name) <= 80),
  last_name     text not null default '' check (char_length(last_name) <= 80),
  phone         text not null default '' check (char_length(phone) <= 40),
  street        text not null default '' check (char_length(street) <= 120),
  house_number  text not null default '' check (char_length(house_number) <= 20),
  address_extra text not null default '' check (char_length(address_extra) <= 120),
  postal_code   text not null default '' check (char_length(postal_code) <= 12),
  city          text not null default '' check (char_length(city) <= 80),
  country       text not null default '' check (char_length(country) <= 60),
  updated_at    timestamptz not null default now()
);

alter table public.member_personal enable row level security;
revoke all on public.member_personal from public, anon, authenticated;
grant select, insert, update on public.member_personal to authenticated;

drop policy if exists member_personal_select on public.member_personal;
drop policy if exists member_personal_insert on public.member_personal;
drop policy if exists member_personal_update on public.member_personal;
create policy member_personal_select on public.member_personal for select to authenticated
  using (user_id = auth.uid() and public.mfa_ok());
create policy member_personal_insert on public.member_personal for insert to authenticated
  with check (user_id = auth.uid() and public.mfa_ok());
create policy member_personal_update on public.member_personal for update to authenticated
  using (user_id = auth.uid() and public.mfa_ok())
  with check (user_id = auth.uid() and public.mfa_ok());

create or replace function public.member_personal_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  NEW.updated_at := now();
  return NEW;
end;
$$;
revoke all on function public.member_personal_touch() from public;
drop trigger if exists member_personal_touch on public.member_personal;
create trigger member_personal_touch before update on public.member_personal
  for each row execute function public.member_personal_touch();

-- Eigene Angaben + Geburtsdatum (null, wenn keins eingetragen ist)
create or replace function public.get_my_personal()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet.'; end if;
  if not public.mfa_ok() then raise exception 'Bitte bestätige zuerst den Code aus deiner Authenticator-App.'; end if;
  select coalesce(to_jsonb(p) - 'user_id' - 'updated_at', '{}'::jsonb) into v
    from (select 1) one left join public.member_personal p on p.user_id = auth.uid();
  return coalesce(v, '{}'::jsonb) || jsonb_build_object(
    'birthdate', (select b.birthdate from public.member_birthdates b where b.id = auth.uid()));
end;
$$;
revoke all on function public.get_my_personal() from public, anon;
grant execute on function public.get_my_personal() to authenticated;

commit;
