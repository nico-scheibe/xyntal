-- Geburtsdatum aus der App: Wer sein Geburtsdatum in der Xyntal-App (Desktop, iOS) eingetragen hat, soll auf der Website
-- nicht noch einmal danach gefragt werden. Die App speichert es in ihrem eigenen Server (SQLite, users.birthdate); die
-- Website kannte es bisher nicht. Folge: verknüpfte Konten mit Datum in der App galten hier als „Geburtsdatum fehlt“,
-- also nicht als aktives Mitglied (private.member_active verlangt age_ok), Profil und Karte waren verborgen.
--
-- NEU: public.service_set_birthdates(p_items jsonb). Nur für den Dienstschlüssel (service_role): Der App-Server ruft sie
--   für die App-Konten, die mit einem Website-Konto verknüpft sind (users.supabase_id), periodisch und gleich nach dem
--   Eintragen auf (server/src/supabase/birthdateSync.ts im App-Repo). p_items ist ein Array
--   [{"id": "<uuid>", "birthdate": "JJJJ-MM-TT"}, …], höchstens 500 Einträge je Aufruf. Antwort je Eintrag:
--     'set'      eingetragen (auch unter 16: dann wird das Konto genauso gesperrt wie über set_my_birthdate)
--     'exists'   die Website hat schon ein Datum – es wird NIE überschrieben (wie set_my_birthdate: einmal setzbar;
--                berichtigen kann nur ein Admin über admin_set_birthdate)
--     'invalid'  keine gültige Kennung oder kein gültiges Datum (Format, vor 1900, in der Zukunft)
--     'unknown'  zur Kennung gibt es kein Profil
--   Die Folgeschritte sind wortgleich mit set_my_birthdate() aus 20261118230000_altersgrenze_inhalte_nachziehen.sql:
--   wartendes Profil durch die Automatik schicken (auto_approve_profile), author_age_ok nachziehen
--   (sync_author_age_ok), und trägt das Datum das Konto nicht (unter 16): Profil auf 'pending' + nicht öffentlich,
--   Karte offline. Ein abgelehntes Profil bleibt abgelehnt.
--
-- RECHTE: EXECUTE nur für service_role; public, anon und authenticated ausdrücklich entzogen. Eingeloggte Mitglieder
--   setzen ihr Datum weiter nur über set_my_birthdate() (für sich selbst). Die Datumswerte landen nicht im Log.
--
-- Nach 20261208120000_ohne_freischaltung.sql. Läuft als Transaktion, darf mehrfach laufen.
-- Test: tests/geburtsdatum_aus_app.sql.
-- Rückgängig: drop function public.service_set_birthdates(jsonb); (bereits übertragene Daten bleiben stehen).
begin;

do $$ begin
  if to_regclass('public.member_birthdates') is null
     or to_regprocedure('public.birthdate_from_text(text)') is null
     or to_regprocedure('public.age_ok(uuid)') is null
     or to_regprocedure('public.sync_author_age_ok(uuid)') is null
     or to_regprocedure('private.member_active(uuid)') is null then
    raise exception 'Voraussetzungen fehlen: erst die Migrationen bis 20261208120000_ohne_freischaltung.sql einspielen, dann diese Datei.';
  end if;
end $$;

create or replace function public.service_set_birthdates(p_items jsonb)
returns table (profile_id uuid, outcome text)
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  v_id uuid;
  b date;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Erwartet wird ein Array [{"id": …, "birthdate": "JJJJ-MM-TT"}].' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 500 then
    raise exception 'Höchstens 500 Einträge je Aufruf.' using errcode = '22023';
  end if;
  for e in select value from jsonb_array_elements(p_items) loop
    v_id := null;
    b := null;
    if jsonb_typeof(e) = 'object'
       and coalesce(e->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_id := (e->>'id')::uuid;
      b := public.birthdate_from_text(e->>'birthdate');
    end if;
    if v_id is null or b is null or b > current_date then
      profile_id := v_id; outcome := 'invalid'; return next; continue;
    end if;
    if not exists (select 1 from public.profiles p where p.id = v_id) then
      profile_id := v_id; outcome := 'unknown'; return next; continue;
    end if;
    -- Einmal gesetzt, bleibt es: ein vorhandenes Website-Datum wird nie überschrieben.
    insert into public.member_birthdates (id, birthdate) values (v_id, b) on conflict (id) do nothing;
    if not found then
      profile_id := v_id; outcome := 'exists'; return next; continue;
    end if;
    -- Ab hier wortgleich mit set_my_birthdate() (20261118230000), uid → v_id.
    update public.profiles set status = status where id = v_id and status = 'pending';
    perform public.sync_author_age_ok(v_id);
    if not public.age_ok(v_id) then
      update public.profiles set status = 'pending', is_public = false
       where id = v_id and status = 'approved';
      update public.waitlist_cards set is_public = false
       where user_id = v_id and is_public;
    end if;
    profile_id := v_id; outcome := 'set'; return next;
  end loop;
end;
$$;
revoke execute on function public.service_set_birthdates(jsonb) from public, anon, authenticated;
grant execute on function public.service_set_birthdates(jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
