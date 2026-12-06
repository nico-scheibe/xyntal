-- Baukasten der Profilseite in der Desktop-App: Der App-Server (Service-Role-Schlüssel) liest und
-- speichert die Seite eines Mitglieds (p_uid, seine Website-Identität aus users.supabase_id).
-- Wie die service_member_*-Funktionen aus 20261230120000_mcp_karte_links.sql leihen sich die
-- Funktionen für genau einen Aufruf dessen Identität und rufen dieselben RPCs wie die Website:
-- get_my_page_state, save_my_page, save_my_page_draft. Damit gelten page_check (Version 2 aus
-- 20261226120000_profil_baukasten.sql, eigenes CSS und Code nur mit Plus), Sperre, Inhaltsfilter
-- und Versionen ohne zweite Fassung.
--
-- service_member_page_state liefert zusätzlich, ob das Mitglied eigenes CSS und eigenen Code
-- speichern darf ("paid", dieselbe Regel wie page_check), damit die App das richtig anzeigt.
--
-- Nach 20261230120000_mcp_karte_links.sql (as_member_claims) und 20261226120000_profil_baukasten.sql.
-- Rückweg: drop function public.service_member_page_state(uuid), public.service_member_save_page(uuid, jsonb),
--   public.service_member_save_page_draft(uuid, jsonb);
begin;

create or replace function public.service_member_page_state(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_restore text; v_out jsonb; v_paid boolean;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then raise exception 'member missing' using errcode = '22023'; end if;
  v_restore := public.as_member_claims(p_uid);
  v_out := public.get_my_page_state();
  perform public.as_member_claims(p_uid, v_restore);
  v_paid := coalesce((select coalesce(p.is_premium, false) or coalesce(p.is_admin, false) from public.profiles p where p.id = p_uid), false);
  return coalesce(v_out, jsonb_build_object('page', null, 'draft', null)) || jsonb_build_object('paid', v_paid, 'card', v_out is not null);
end;
$$;
revoke execute on function public.service_member_page_state(uuid) from public, anon, authenticated;
grant execute on function public.service_member_page_state(uuid) to service_role;

create or replace function public.service_member_save_page(p_uid uuid, p_page jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_restore text; v_out jsonb;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then raise exception 'member missing' using errcode = '22023'; end if;
  v_restore := public.as_member_claims(p_uid);
  v_out := public.save_my_page(p_page);
  perform public.as_member_claims(p_uid, v_restore);
  return v_out;
end;
$$;
revoke execute on function public.service_member_save_page(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.service_member_save_page(uuid, jsonb) to service_role;

create or replace function public.service_member_save_page_draft(p_uid uuid, p_page jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_restore text; v_out boolean;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if p_uid is null then raise exception 'member missing' using errcode = '22023'; end if;
  v_restore := public.as_member_claims(p_uid);
  v_out := public.save_my_page_draft(p_page);
  perform public.as_member_claims(p_uid, v_restore);
  return v_out;
end;
$$;
revoke execute on function public.service_member_save_page_draft(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.service_member_save_page_draft(uuid, jsonb) to service_role;

commit;
