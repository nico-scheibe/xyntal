-- Namensschild in den Chats statt auf der Karte.
--
-- Auftrag nico 09.12.2026: „name plate soll bei nachrichten bei den chats angezeigt werden für alle user nicht auf der
-- xyntal card“. Die Website und die App zeigen das Namensschild (look.plate) jetzt in der Gesprächsliste und im Kopf
-- eines Direktchats; auf der Karte nicht mehr.
--
-- • service_get_message_looks(p_uids, p_viewer): wie 20270112120000_designs_besitzer_sichtbar.sql, neu allein: 'plate'
--   (Teil vom Typ nameplate) mit denselben Regeln (Paket der Person; live, Betrachter Admin, oder gesperrt und die
--   Person ist Admin). Personen mit nur einem Namensschild sind jetzt auch in der Antwort.
--
-- Nach 20270112120000_designs_besitzer_sichtbar.sql ausführen. Darf mehrfach laufen.
-- Test: tests/namensschild_chats.sql
begin;

do $$ begin
  if to_regprocedure('public.cosmetic_owner_admin(uuid)') is null then
    raise exception 'Voraussetzung fehlt: erst 20270112120000_designs_besitzer_sichtbar.sql einspielen';
  end if;
end $$;

create or replace function public.service_get_message_looks(p_uids uuid[], p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_owner boolean;
  v_out jsonb := '{}'::jsonb;
  v_one jsonb;
  v_look jsonb;
  v_val text;
  v_uid uuid;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  v_admin := p_viewer is not null and coalesce((
      select p.is_admin and not public.ban_active(p.banned, p.banned_until)
        from public.profiles p where p.id = p_viewer), false)
    and exists (select 1 from auth.mfa_factors f where f.user_id = p_viewer and f.status = 'verified');
  for v_uid in
    select distinct u from unnest(coalesce(p_uids, '{}'::uuid[])) u where u is not null limit 300
  loop
    select c.look into v_look from public.waitlist_cards c where c.user_id = v_uid order by c.handle nulls last limit 1;
    if v_look is null or jsonb_typeof(v_look) <> 'object' or not public.card_look_allowed(v_uid) then continue; end if;
    v_owner := public.cosmetic_owner_admin(v_uid);
    v_one := '{}'::jsonb;
    -- Nachrichten-Design
    if jsonb_typeof(v_look->'bubble') = 'string' then
      v_val := v_look->>'bubble';
      if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and exists (
           select 1 from public.cosmetic_items i
            where i.id = v_val and i.typ = 'messageStyle'
              and (i.status = 'live' or v_admin or (i.status = 'admin_only' and v_owner))) then
        v_one := v_one || jsonb_build_object('bubble', v_val);
      end if;
    end if;
    -- Rahmen um Nachrichten (frames.message)
    if jsonb_typeof(v_look->'frames'->'message') = 'string' then
      v_val := v_look->'frames'->>'message';
      if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and v_val <> 'none' and exists (
           select 1 from public.cosmetic_items i
            where i.id = v_val and (i.status = 'live' or v_admin or (i.status = 'admin_only' and v_owner))) then
        v_one := v_one || jsonb_build_object('frame', v_val);
      end if;
    end if;
    -- Namensschild (look.plate): in den Chats neben dem Namen
    if jsonb_typeof(v_look->'plate') = 'string' then
      v_val := v_look->>'plate';
      if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and exists (
           select 1 from public.cosmetic_items i
            where i.id = v_val and i.typ = 'nameplate'
              and (i.status = 'live' or v_admin or (i.status = 'admin_only' and v_owner))) then
        v_one := v_one || jsonb_build_object('plate', v_val);
      end if;
    end if;
    if v_one <> '{}'::jsonb then
      if v_look->'still' = 'true'::jsonb then v_one := v_one || jsonb_build_object('still', true); end if;
      v_out := v_out || jsonb_build_object(v_uid::text, v_one);
    end if;
  end loop;
  return v_out;
end;
$$;
revoke execute on function public.service_get_message_looks(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.service_get_message_looks(uuid[], uuid) to service_role;

notify pgrst, 'reload schema';

commit;
