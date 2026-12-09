-- Designs, die jemand besitzt, sehen alle: Karte, Rahmen, Avatar-Deko, Namensschild, Effekt, Banner, Thema,
-- Nachrichten-Design und Nachrichten-Rahmen, auf der Website und in der App.
--
-- Auftrag nico 09.12.2026: „die andere person sieht meine designs gar nicht … wenn ich es kaufe soll die person meine
-- designs sehen“. Bisher galt beim Anzeigen die Freigabe des BETRACHTERS: ein gesperrtes Teil (Status 'admin_only')
-- sah nur ein Admin. Darum sah z. B. ein normales Mitglied nicos Nachrichten-Deko nicht.
--
-- Neu: Ein gesperrtes Teil ('admin_only') wird allen gezeigt, wenn der BESITZER es nutzen darf, also Admin ist
-- (Admin-Konto mit bestätigter 2FA, nicht gesperrt). Live-Teile wie bisher für alle; Entwürfe ('entwurf') weiter nur
-- für Admins. Auswählen und Speichern bleibt unverändert: Nicht-Admins können gesperrte Teile nicht neu wählen.
--
-- • cosmetic_shown(p_id, p_owner): live, oder der Betrachter ist Admin (wie cosmetic_visible), oder 'admin_only' und
--   der Besitzer ist Admin. cosmetic_owner_admin(p_owner) prüft den Besitzer.
-- • card_look_clean(): die live eingespielte Fassung wird übernommen und nur cosmetic_visible(v_val) durch
--   cosmetic_shown(v_val, p_uid) ersetzt (so passt es zu jeder vorher eingespielten Fassung, auch mit
--   20270111120000_profilseiten_designs.sql). Alle Leser (get_card_look, get_member_cards, service_get_card_look,
--   get_my_card_look_clean, save_my_card_look) laufen darüber.
-- • service_get_message_looks(): wie 20270109120000_nachrichten_deko.sql, zusätzlich 'admin_only', wenn die Person
--   Admin ist.
--
-- Nach 20270108120000_design_pakete_entwurf.sql und 20270109120000_nachrichten_deko.sql ausführen. Darf mehrfach laufen.
-- Test: tests/designs_besitzer_sichtbar.sql
begin;

do $$ begin
  if to_regprocedure('public.card_look_clean(jsonb, uuid, boolean)') is null
     or to_regprocedure('public.cosmetic_visible(text)') is null
     or to_regprocedure('public.service_get_message_looks(uuid[], uuid)') is null then
    raise exception 'Voraussetzungen fehlen: erst 20270108120000_design_pakete_entwurf.sql und 20270109120000_nachrichten_deko.sql einspielen';
  end if;
end $$;

-- Ist der Besitzer Admin (bestätigte 2FA, nicht gesperrt)?
create or replace function public.cosmetic_owner_admin(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is not null
     and coalesce((select p.is_admin and not public.ban_active(p.banned, p.banned_until)
                     from public.profiles p where p.id = p_owner), false)
     and exists (select 1 from auth.mfa_factors f where f.user_id = p_owner and f.status = 'verified');
$$;
revoke execute on function public.cosmetic_owner_admin(uuid) from public, anon, authenticated;

-- Darf dieses Teil am Profil von p_owner gezeigt werden?
create or replace function public.cosmetic_shown(p_id text, p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cosmetic_items i
                  where i.id = p_id
                    and (i.status = 'live' or public.is_admin()
                         or (i.status = 'admin_only' and public.cosmetic_owner_admin(p_owner))));
$$;
revoke execute on function public.cosmetic_shown(text, uuid) from public, anon, authenticated;

-- card_look_clean: live eingespielte Fassung, nur die Sichtbarkeitsprüfung tauschen
do $$
declare
  v_def text := pg_get_functiondef('public.card_look_clean(jsonb, uuid, boolean)'::regprocedure);
  v_new text;
begin
  v_new := replace(v_def, 'public.cosmetic_visible(v_val)', 'public.cosmetic_shown(v_val, p_uid)');
  if v_new <> v_def then
    execute v_new;
  elsif position('public.cosmetic_shown(v_val, p_uid)' in v_def) = 0 then
    raise exception 'card_look_clean hat eine unerwartete Fassung (keine Prüfung cosmetic_visible gefunden)';
  end if;
end $$;
revoke execute on function public.card_look_clean(jsonb, uuid, boolean) from public, anon, authenticated;

-- Nachrichten-Deko: wie 20270109120000_nachrichten_deko.sql, neu allein: v_owner (Besitzer ist Admin)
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
