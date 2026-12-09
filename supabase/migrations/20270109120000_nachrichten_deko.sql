-- Nachrichten-Deko (Profil-Design „Nachrichten-Design“, look.bubble) in jedem Chat, für alle Betrachter.
--
-- Auftrag nico 09.12.2026: „message decoration soll in jedem chat sichtbar sein website und app – für alle“.
-- Die Chats laufen über den App-Server (api.xyntal.de, eigene Nutzer-IDs). Er kennt zu jedem Mitglied die
-- Supabase-ID und fragt hier für alle Mitglieder eines Gesprächs auf einmal nach, mit dem Dienstschlüssel.
--
-- • service_get_message_looks(p_uids uuid[], p_viewer uuid) → { "<uid>": { "bubble": id, "frame": id, "still": true } }
--   Nur service_role (service_caller_ok). Pro Person nur die Teile für Nachrichten: bubble (Nachrichten-Design),
--   frames.message (Rahmen um Nachrichten) und still („Ohne Bewegung“). Personen ohne etwas davon fehlen.
-- • Gleiche Regeln wie card_look_clean (20270108120000_design_pakete_entwurf.sql): nur mit Gestaltungspaket der
--   Person (card_look_allowed), nur gültige Kennungen, und nur Teile, die der BETRACHTER sehen darf: live, oder der
--   Betrachter (p_viewer) ist Admin mit bestätigter 2FA. Kein Nicht-Admin sieht ein gesperrtes Teil.
--   is_admin() liest auth.uid(), das es beim Dienstschlüssel nicht gibt; darum hier dieselbe Prüfung für p_viewer
--   (ohne die Sitzungsstufe mfa_ok, die der App-Server schon selbst prüft).
-- • Höchstens 300 Personen je Aufruf.
--
-- Nach 20270108120000_design_pakete_entwurf.sql ausführen. Darf mehrfach laufen.
begin;

do $$ begin
  if to_regclass('public.cosmetic_items') is null
     or to_regprocedure('public.card_look_allowed(uuid)') is null
     or to_regprocedure('public.service_caller_ok()') is null then
    raise exception 'Voraussetzungen fehlen: erst 20270108120000_design_pakete_entwurf.sql einspielen';
  end if;
end $$;

create or replace function public.service_get_message_looks(p_uids uuid[], p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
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
    v_one := '{}'::jsonb;
    -- Nachrichten-Design
    if jsonb_typeof(v_look->'bubble') = 'string' then
      v_val := v_look->>'bubble';
      if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and exists (
           select 1 from public.cosmetic_items i
            where i.id = v_val and i.typ = 'messageStyle' and (i.status = 'live' or v_admin)) then
        v_one := v_one || jsonb_build_object('bubble', v_val);
      end if;
    end if;
    -- Rahmen um Nachrichten (frames.message)
    if jsonb_typeof(v_look->'frames'->'message') = 'string' then
      v_val := v_look->'frames'->>'message';
      if v_val ~ '^[a-z0-9][a-z0-9.-]{0,47}$' and v_val <> 'none' and exists (
           select 1 from public.cosmetic_items i
            where i.id = v_val and (i.status = 'live' or v_admin)) then
        v_one := v_one || jsonb_build_object('frame', v_val);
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
