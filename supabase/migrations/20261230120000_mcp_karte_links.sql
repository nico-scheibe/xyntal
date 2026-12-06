-- Claude-Connector (MCP) des App-Servers: Links und Statistik der Seite xyntal.com/name.
-- Der App-Server ruft mit dem Service-Role-Schlüssel auf und nennt das Mitglied (p_uid, seine
-- Website-Identität aus users.supabase_id). Die Funktionen leihen sich für genau einen Aufruf
-- dessen Identität (request.jwt.claims) und rufen dieselben RPCs wie /profil: get_my_links,
-- save_my_links, get_my_card_stats. So gelten Grenzen, Sperre, Zeitfenster und Prüfungen
-- ohne zweite Fassung. Danach wird die Identität des Aufrufers wiederhergestellt.
--
-- Rückweg: drop function public.service_member_links(uuid), public.service_member_save_links(uuid, jsonb),
--   public.service_member_card_stats(uuid, int), public.as_member_claims(uuid, text);
begin;


-- In public, weil das Schema private in Produktion supabase_admin gehört (kein create für postgres).
-- Für niemanden aufrufbar (execute entzogen), nur aus den service_member_*-Funktionen unten.
-- Setzt die Identität für den laufenden Aufruf; gibt die vorherigen Werte zurück (zum Wiederherstellen).
create or replace function public.as_member_claims(p_uid uuid, p_restore text default null)
returns text language plpgsql volatile set search_path = '' as $$
declare v_before text := coalesce(current_setting('request.jwt.claims', true), '') || chr(31) || coalesce(current_setting('request.jwt.claim.sub', true), '')
                           || chr(31) || coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if p_restore is not null then
    perform set_config('request.jwt.claims', split_part(p_restore, chr(31), 1), true);
    perform set_config('request.jwt.claim.sub', split_part(p_restore, chr(31), 2), true);
    perform set_config('request.jwt.claim.role', split_part(p_restore, chr(31), 3), true);
    return null;
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  return v_before;
end;
$$;
revoke execute on function public.as_member_claims(uuid, text) from public, anon, authenticated, service_role;

create or replace function public.service_member_links(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_restore text; v_out jsonb;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then raise exception 'member missing' using errcode = '22023'; end if;
  v_restore := public.as_member_claims(p_uid);
  v_out := public.get_my_links();
  perform public.as_member_claims(p_uid, v_restore);
  return v_out;
end;
$$;
revoke execute on function public.service_member_links(uuid) from public, anon, authenticated;
grant execute on function public.service_member_links(uuid) to service_role;

create or replace function public.service_member_save_links(p_uid uuid, p_links jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_restore text; v_out jsonb;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then raise exception 'member missing' using errcode = '22023'; end if;
  v_restore := public.as_member_claims(p_uid);
  v_out := public.save_my_links(p_links);
  perform public.as_member_claims(p_uid, v_restore);
  return v_out;
end;
$$;
revoke execute on function public.service_member_save_links(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.service_member_save_links(uuid, jsonb) to service_role;

create or replace function public.service_member_card_stats(p_uid uuid, p_days int default 7)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_restore text; v_out jsonb;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then raise exception 'member missing' using errcode = '22023'; end if;
  v_restore := public.as_member_claims(p_uid);
  v_out := public.get_my_card_stats(p_days);
  perform public.as_member_claims(p_uid, v_restore);
  return v_out;
end;
$$;
revoke execute on function public.service_member_card_stats(uuid, int) from public, anon, authenticated;
grant execute on function public.service_member_card_stats(uuid, int) to service_role;

commit;
