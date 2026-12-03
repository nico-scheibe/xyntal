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
--     'error'    dieser Eintrag ist gescheitert (ohne Fehlertext); die anderen laufen weiter
--   age_mismatch: bei 'exists' true, wenn App- und Website-Datum auf verschiedenen Seiten der 16 liegen (nur das,
--   keine Werte; der App-Server zählt es im Log).
--   Die Folgeschritte sind wortgleich mit set_my_birthdate() aus 20261118230000_altersgrenze_inhalte_nachziehen.sql:
--   wartendes Profil durch die Automatik schicken (auto_approve_profile), author_age_ok nachziehen
--   (sync_author_age_ok), und trägt das Datum das Konto nicht (unter 16): Profil auf 'pending' + nicht öffentlich,
--   Karte offline. Ein abgelehntes Profil bleibt abgelehnt.
--
-- RECHTE: EXECUTE nur für service_role; public, anon und authenticated ausdrücklich entzogen. Zusätzlich prüft die
--   Funktion selbst die JWT-Rolle (service_caller_ok). Eingeloggte Mitglieder setzen ihr Datum weiter nur über
--   set_my_birthdate() (für sich selbst). Die Datumswerte landen nicht im Log.
--
-- NEU AUCH: public.app_bridge_confirmed_email(uuid), nur service_role: die BESTÄTIGTE Adresse eines Website-Kontos
--   (sonst null). Die App-Brücke nimmt sie als letzten Weg, wenn die Auth-Admin-API den Schlüssel ablehnt.
--
-- Nach 20261208120000_ohne_freischaltung.sql. Läuft als Transaktion, darf mehrfach laufen.
-- Test: tests/geburtsdatum_aus_app.sql.
-- Rückgängig: drop function public.service_set_birthdates(jsonb); drop function public.app_bridge_confirmed_email(uuid);
--   drop function public.service_caller_ok(); (bereits übertragene Daten bleiben stehen).
begin;

do $$ begin
  if to_regclass('public.member_birthdates') is null
     or to_regprocedure('public.birthdate_from_text(text)') is null
     or to_regprocedure('public.age_ok(uuid)') is null
     or to_regprocedure('public.sync_author_age_ok(uuid)') is null
     or to_regprocedure('private.member_active(uuid)') is null
     or to_regprocedure('auth.role()') is null then
    raise exception 'Voraussetzungen fehlen: erst die Migrationen bis 20261208120000_ohne_freischaltung.sql einspielen, dann diese Datei.';
  end if;
end $$;

-- Wer ruft: über PostgREST nur der Dienstschlüssel (auth.role() = 'service_role'). Zusätzlich zur Rechtevergabe
--   geprüft, falls einmal ein Recht zu weit vergeben wird. Ohne JWT-Rolle (direkt in der Datenbank) darf nur ein
--   Superuser oder postgres, z. B. für Tests und Wartung. Supabases auth.role() liest request.jwt.claim.role bzw.
--   request.jwt.claims->>'role'.
create or replace function public.service_caller_ok()
returns boolean language sql stable set search_path = '' as $$
  select case
    when coalesce(auth.role(), '') <> '' then auth.role() = 'service_role'
    else session_user = 'postgres' or exists (select 1 from pg_catalog.pg_roles r where r.rolname = session_user and r.rolsuper)
  end;
$$;
revoke execute on function public.service_caller_ok() from public, anon, authenticated;

-- Rückgabe geändert (age_mismatch, 'error'): die Fassung von vorher erst entfernen.
drop function if exists public.service_set_birthdates(jsonb);
create function public.service_set_birthdates(p_items jsonb)
returns table (profile_id uuid, outcome text, age_mismatch boolean)
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  v_id uuid;
  b date;
  v_have date;
  v_limit date := (current_date - interval '16 years')::date;
begin
  if not public.service_caller_ok() then
    raise exception 'Nur für den Dienstschlüssel.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Erwartet wird ein Array [{"id": …, "birthdate": "JJJJ-MM-TT"}].' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 500 then
    raise exception 'Höchstens 500 Einträge je Aufruf.' using errcode = '22023';
  end if;
  for e in select value from jsonb_array_elements(p_items) loop
    v_id := null;
    b := null;
    age_mismatch := false;
    if jsonb_typeof(e) = 'object'
       and coalesce(e->>'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_id := (e->>'id')::uuid;
      b := public.birthdate_from_text(e->>'birthdate');
    end if;
    profile_id := v_id;
    if v_id is null or b is null or b > current_date then
      outcome := 'invalid'; return next; continue;
    end if;
    -- Ein Eintrag, der scheitert, hält den Rest des Stapels nicht auf: eigener Unterblock, seine Änderungen werden
    --   zurückgenommen, Antwort 'error' ohne Fehlertext (der könnte Daten enthalten).
    begin
      if not exists (select 1 from public.profiles p where p.id = v_id) then
        outcome := 'unknown'; return next; continue;
      end if;
      -- Einmal gesetzt, bleibt es: ein vorhandenes Website-Datum wird nie überschrieben.
      insert into public.member_birthdates (id, birthdate) values (v_id, b) on conflict (id) do nothing;
      if not found then
        -- Nur ob App- und Website-Datum auf verschiedenen Seiten der 16 liegen, nie die Werte.
        select m.birthdate into v_have from public.member_birthdates m where m.id = v_id;
        age_mismatch := (v_have <= v_limit) <> (b <= v_limit);
        outcome := 'exists'; return next; continue;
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
      outcome := 'set';
    exception when others then
      raise log 'service_set_birthdates: Eintrag % fehlgeschlagen (%)', v_id, sqlstate;
      age_mismatch := false;
      outcome := 'error';
    end;
    return next;
  end loop;
end;
$$;
revoke execute on function public.service_set_birthdates(jsonb) from public, anon, authenticated;
grant execute on function public.service_set_birthdates(jsonb) to service_role;

-- Bestätigte Adresse eines Website-Kontos für die App-Brücke (server/src/supabase/bridge.ts, emailOf). Nur bestätigte
--   Adressen: Über sie verknüpft die App Konten und prüft vor der Übernahme eines Platzhalters, ob die bewiesene
--   Adresse noch die des Website-Kontos ist. null, wenn es keine bestätigte Adresse gibt.
create or replace function public.app_bridge_confirmed_email(uid uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then
    raise exception 'Nur für den Dienstschlüssel.' using errcode = '42501';
  end if;
  return (select lower(btrim(u.email)) from auth.users u where u.id = uid and u.email_confirmed_at is not null);
end;
$$;
revoke execute on function public.app_bridge_confirmed_email(uuid) from public, anon, authenticated;
grant execute on function public.app_bridge_confirmed_email(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
