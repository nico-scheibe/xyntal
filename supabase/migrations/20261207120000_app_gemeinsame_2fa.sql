-- Gemeinsame 2FA für Website und Desktop-App.
--
-- WOFÜR: Die Website nutzt die 2FA von Supabase (TOTP-Faktoren in auth.mfa_factors). Die Xyntal-Desktop-App hat einen
-- eigenen Server mit eigenem TOTP. Für verknüpfte Konten soll es nur EIN TOTP-Geheimnis geben: derselbe Code aus
-- derselben Authenticator-App gilt auf der Website und in der App. Dafür liest, setzt und löscht der App-Server den
-- Supabase-Faktor über diese vier Funktionen:
--   - app_totp_factors(p_users)        je Konto aus p_users, das es gibt, genau eine Zeile: das Geheimnis des neuesten
--                                      bestätigten TOTP-Faktors oder null (keine 2FA). Unbekannte Konten fehlen, damit
--                                      „Konto weg“ nicht als „2FA aus“ gilt (Abgleich; höchstens 1000 Konten je Aufruf,
--                                      null/leer → keine Zeilen);
--   - app_totp_factor(p_user)          dasselbe für ein Konto (null = keine 2FA), unbekanntes Konto → Fehler 22023;
--   - app_totp_enroll(p_user, p_secret) legt einen bestätigten Faktor mit dem Geheimnis aus der App an. Gibt es schon
--                                      einen bestätigten TOTP-Faktor, ändert sie nichts und meldet 'exists_same'
--                                      (gleiches Geheimnis) bzw. 'exists_other'; sonst löscht sie angefangene,
--                                      unbestätigte TOTP-Faktoren und meldet 'created'. Hat das Konto danach mehr als
--                                      einen bestätigten TOTP-Faktor (gleichzeitig auf der Website eingerichtet), nimmt
--                                      sie ihren eigenen wieder heraus und meldet 'exists_other';
--   - app_totp_remove(p_user)          löscht alle TOTP-Faktoren des Kontos (2FA in der App ausgeschaltet), gibt die
--                                      Anzahl zurück.
--
-- WER RUFT AUF: nur der App-Server, mit dem service_role-Key über PostgREST (/rest/v1/rpc/...).
--
-- WARUM NUR service_role: Die Funktionen geben das TOTP-Geheimnis im Klartext heraus bzw. setzen es für ein beliebiges
-- Konto. Wer sie aufrufen kann, kann die 2FA jedes Kontos lesen, ersetzen oder abschalten. Deshalb haben public, anon
-- und authenticated kein Ausführungsrecht; es gibt keinen Weg über die Website.
--
-- Spalten wie im Supabase-Auth-Schema: factor_type auth.factor_type ('totp', 'webauthn', 'phone'), status
-- auth.factor_status ('unverified', 'verified'), created_at/updated_at not null, eindeutiger Index auf
-- (friendly_name, user_id) bei nicht leerem Namen. Die Website nennt ihre Faktoren 'Xyntal JJJJ-MM-TT', die App 'Xyntal'.
-- Gelöschte oder geänderte Faktoren lassen gemerkte Geräte verfallen (Trigger aus 20261205120000_geraet_merken.sql).
-- Darf mehrfach laufen.

begin;

-- Frühere Fassung ohne Parameter (gab die Geheimnisse aller Konten heraus) darf nicht übrig bleiben.
drop function if exists public.app_totp_factors();

create or replace function public.app_totp_factors(p_users uuid[])
returns table(user_id uuid, secret text) language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(pg_catalog.cardinality(p_users), 0) > 1000 then
    raise exception 'app_totp_factors: höchstens 1000 Konten je Aufruf' using errcode = '22023';
  end if;
  return query
    select u.id, (select f.secret
                    from auth.mfa_factors f
                   where f.user_id = u.id
                     and f.factor_type = 'totp'::auth.factor_type and f.status = 'verified'::auth.factor_status
                   order by f.created_at desc, f.id desc
                   limit 1)
      from auth.users u
     where u.id = any (coalesce(p_users, '{}'::uuid[]));
end $$;
revoke all on function public.app_totp_factors(uuid[]) from public, anon, authenticated;
grant execute on function public.app_totp_factors(uuid[]) to service_role;

create or replace function public.app_totp_factor(p_user uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'app_totp_factor: Konto % gibt es nicht', p_user using errcode = '22023';
  end if;
  return (select f.secret
            from auth.mfa_factors f
           where f.user_id = p_user and f.factor_type = 'totp'::auth.factor_type and f.status = 'verified'::auth.factor_status
           order by f.created_at desc, f.id desc
           limit 1);
end $$;
revoke all on function public.app_totp_factor(uuid) from public, anon, authenticated;
grant execute on function public.app_totp_factor(uuid) to service_role;

create or replace function public.app_totp_enroll(p_user uuid, p_secret text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_existing text;
  v_id uuid := gen_random_uuid();
begin
  if p_secret is null or p_secret !~ '^[A-Z2-7]{16,128}=*$' then
    raise exception 'app_totp_enroll: ungültiges Geheimnis (Base32 erwartet)' using errcode = '22023';
  end if;
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'app_totp_enroll: Konto % gibt es nicht', p_user using errcode = '22023';
  end if;

  -- Zwei gleichzeitige Aufrufe für dasselbe Konto nacheinander abarbeiten.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('app_totp_enroll:' || p_user::text, 0));

  select f.secret into v_existing
    from auth.mfa_factors f
   where f.user_id = p_user and f.factor_type = 'totp'::auth.factor_type and f.status = 'verified'::auth.factor_status
   order by f.created_at desc, f.id desc
   limit 1;
  if found then
    -- Base32-Auffüllung ('=') zählt nicht als Unterschied.
    if pg_catalog.rtrim(coalesce(v_existing, ''), '=') = pg_catalog.rtrim(p_secret, '=') then
      return 'exists_same';
    end if;
    return 'exists_other';
  end if;

  delete from auth.mfa_factors f
   where f.user_id = p_user and f.factor_type = 'totp'::auth.factor_type and f.status = 'unverified'::auth.factor_status;

  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
  values (v_id, p_user, 'Xyntal', 'totp'::auth.factor_type, 'verified'::auth.factor_status, p_secret,
          now(), now());

  -- Die Sperre oben hält nur andere Aufrufe dieser Funktion auf, nicht die Website. Wurde dort gleichzeitig ein Faktor
  -- bestätigt, gibt es jetzt mehr als einen: den eigenen wieder herausnehmen, der von der Website gilt.
  if (select count(*) from auth.mfa_factors f
       where f.user_id = p_user and f.factor_type = 'totp'::auth.factor_type
         and f.status = 'verified'::auth.factor_status) <> 1 then
    delete from auth.mfa_factors f where f.id = v_id;
    return 'exists_other';
  end if;
  return 'created';
end $$;
revoke all on function public.app_totp_enroll(uuid, text) from public, anon, authenticated;
grant execute on function public.app_totp_enroll(uuid, text) to service_role;

create or replace function public.app_totp_remove(p_user uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  v_count integer;
begin
  delete from auth.mfa_factors f where f.user_id = p_user and f.factor_type = 'totp'::auth.factor_type;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.app_totp_remove(uuid) from public, anon, authenticated;
grant execute on function public.app_totp_remove(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
