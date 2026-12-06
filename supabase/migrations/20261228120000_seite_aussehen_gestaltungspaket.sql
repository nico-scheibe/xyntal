-- Aussehen der Seite xyntal.com/name und das Gestaltungspaket (Einmalkauf).
--
-- • waitlist_cards.look (jsonb, höchstens 1200 Bytes): Schrift ('font'), Text-Effekt des Namens ('fx'),
--   Form des Profilbilds ('avatar'), Mauszeiger ('cursor'), eigene Musik ('music' Pfad im Eimer
--   card-audio, 'music_title', 'music_own' = Bestätigung „eigene Musik“) und die Warteliste der Seite
--   ('wl' an/aus, 'wl_text' eigener Satz; Einträge: 20261229120000_seite_warteliste_domain.sql).
--   Eigene Spalte statt 'design': die App schreibt 'design' (1000 Bytes) neu und kennt diese Schlüssel nicht.
-- • card_look_options(): die einzige Liste der Werte und ihrer Stufe ('free' oder 'pack').
--   Stufe 'pack' braucht das Gestaltungspaket, einen bezahlten Tarif (is_premium) oder Admin.
-- • card_look_clean(look, allowed): behält nur bekannte Schlüssel und erlaubte Werte; ohne Freischaltung
--   fallen Paket-Werte und Musik weg. get_card_look liest damit immer den aktuellen Stand (läuft ein
--   Tarif aus, verschwinden die Paket-Werte von selbst, gespeichert bleiben sie).
-- • Gestaltungspaket = exklusives Design 'gestaltung' (design_unlocks, 20261111120000_design_unlocks.sql):
--   Admins schalten es dort frei; der App-Server nach dem Kauf über service_grant_design_pack
--   (und nimmt es bei Erstattung über service_revoke_design_pack zurück).
-- • RPCs: get_my_card_look() (Konto), save_my_card_look(p_look) (Konto), get_card_look(p_handle) (alle,
--   öffentliche Karte), has_design_pack(uid) (intern, auch für die Upload-Regel).
-- • Eimer card-audio (öffentlich, 10 MB, mp3/m4a/ogg/webm): nur in den eigenen Ordner, nur mit Freischaltung,
--   höchstens 5 Dateien je Konto (my_card_audio_count()).
--
-- Nach 20261227120000_links_zeitplan_statistik.sql ausführen. Darf mehrfach laufen.
-- Test: tests/seite_aussehen_gestaltungspaket.sql
begin;

-- ---------- Gestaltungspaket als exklusives Design ----------
-- Nur für das Freischalten von Hand im Admin-Bereich nötig (Kauf und Anzeige brauchen es nicht).
-- In Produktion gehört die Funktion teils einer anderen Rolle (supabase_admin): dann bleibt sie,
-- wie sie ist, und die Migration läuft trotzdem durch. Nachholen als Eigentümer:
--   create or replace function public.exclusive_designs() returns text[] language sql immutable
--     set search_path = '' as $f$ select array['snow', 'gestaltung']::text[] $f$;
do $do$
declare v_owner text;
begin
  select pg_catalog.pg_get_userbyid(p.proowner) into v_owner
    from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.exclusive_designs()');
  if v_owner is null or v_owner = current_user
     or exists (select 1 from pg_catalog.pg_roles r where r.rolname = current_user and r.rolsuper) then
    execute $f$
      create or replace function public.exclusive_designs()
      returns text[] language sql immutable set search_path = '' as $b$
        select array['snow', 'gestaltung']::text[];
      $b$
    $f$;
  else
    raise notice 'exclusive_designs() gehört %, bleibt unverändert (Gestaltungspaket im Admin-Bereich nicht von Hand vergebbar)', v_owner;
  end if;
end
$do$;

create or replace function public.has_design_pack(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.design_unlocks d
                  where d.user_id = p_uid and d.design = 'gestaltung' and d.revoked_at is null);
$$;
revoke execute on function public.has_design_pack(uuid) from public, anon;
grant execute on function public.has_design_pack(uuid) to authenticated;

-- Darf das Konto die Paket-Werte nutzen? Paket, bezahlter Tarif oder Admin; nie gesperrt.
create or replace function public.card_look_allowed(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (p.is_premium or p.is_admin or public.has_design_pack(p_uid))
                          and not public.ban_active(p.banned, p.banned_until)
                     from public.profiles p where p.id = p_uid), false);
$$;
revoke execute on function public.card_look_allowed(uuid) from public, anon;
grant execute on function public.card_look_allowed(uuid) to authenticated;

-- ---------- Aussehen ----------
alter table public.waitlist_cards add column if not exists look jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'waitlist_cards_look_check') then
    alter table public.waitlist_cards add constraint waitlist_cards_look_check
      check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 1200);
  end if;
end $$;

-- Werte und Stufen (Gegenstück: OPTIONS in public/card-look.js)
create or replace function public.card_look_options()
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'font',   jsonb_build_object('sans', 'free', 'serif', 'free', 'display', 'pack', 'mono', 'pack', 'rounded', 'pack'),
    'fx',     jsonb_build_object('none', 'free', 'gradient', 'pack', 'shimmer', 'pack', 'glow', 'pack', 'type', 'pack'),
    'avatar', jsonb_build_object('circle', 'free', 'rounded', 'free', 'square', 'free', 'hexagon', 'pack', 'blob', 'pack', 'star', 'pack'),
    'cursor', jsonb_build_object('default', 'free', 'dot', 'pack', 'ring', 'pack', 'glow', 'pack'));
$$;
grant execute on function public.card_look_options() to anon, authenticated, service_role;

create or replace function public.card_look_clean(p_look jsonb, p_uid uuid, p_allowed boolean)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_opts jsonb := public.card_look_options();
  v_out jsonb := '{}'::jsonb;
  v_key text;
  v_val text;
  v_tier text;
  v_txt text;
begin
  if p_look is null or jsonb_typeof(p_look) <> 'object' then return v_out; end if;
  foreach v_key in array array['font', 'fx', 'avatar', 'cursor'] loop
    v_val := p_look->>v_key;
    v_tier := v_opts->v_key->>coalesce(v_val, '');
    if v_tier = 'free' or (v_tier = 'pack' and p_allowed) then v_out := v_out || jsonb_build_object(v_key, v_val); end if;
  end loop;
  -- Eigene Musik: Datei im eigenen Ordner, bestätigt eigene Musik, nur mit Freischaltung
  if p_allowed and coalesce(p_look->>'music', '') ~ ('^' || p_uid::text || '/[0-9a-f-]{36}\.(mp3|m4a|ogg|webm)$')
     and coalesce(p_look->>'music_own', '') = 'true' then
    v_txt := left(regexp_replace(btrim(coalesce(p_look->>'music_title', '')), '[[:cntrl:]]', '', 'g'), 60);
    v_out := v_out || jsonb_build_object('music', p_look->>'music', 'music_own', true, 'music_title', v_txt);
  end if;
  -- Warteliste: für alle
  if coalesce(p_look->>'wl', '') = 'true' then
    v_txt := left(regexp_replace(btrim(coalesce(p_look->>'wl_text', '')), '[[:cntrl:]]', '', 'g'), 80);
    v_out := v_out || jsonb_build_object('wl', true, 'wl_text', v_txt);
  end if;
  return v_out;
end;
$$;
revoke execute on function public.card_look_clean(jsonb, uuid, boolean) from public, anon, authenticated;

create or replace function public.get_my_card_look()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_look jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select c.look into v_look from public.waitlist_cards c where c.user_id = v_uid order by c.handle nulls last limit 1;
  return jsonb_build_object('look', coalesce(v_look, '{}'::jsonb), 'allowed', public.card_look_allowed(v_uid),
                            'pack', public.has_design_pack(v_uid), 'options', public.card_look_options());
end;
$$;
revoke execute on function public.get_my_card_look() from public, anon;
grant execute on function public.get_my_card_look() to authenticated;

create or replace function public.save_my_card_look(p_look jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_clean jsonb; v_rows int;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = v_uid and public.ban_active(banned, banned_until)) then
    raise exception 'account banned' using errcode = '42501';
  end if;
  if p_look is null or jsonb_typeof(p_look) <> 'object' then raise exception 'look must be an object' using errcode = '22023'; end if;
  if coalesce(p_look->>'music', '') <> '' and coalesce(p_look->>'music_own', '') <> 'true' then
    raise exception 'XYNTAL_LOOK:music_own' using errcode = '22023';
  end if;
  v_clean := public.card_look_clean(p_look, v_uid, public.card_look_allowed(v_uid));
  update public.waitlist_cards set look = v_clean where user_id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'XYNTAL_LOOK:no_card' using errcode = 'P0002'; end if;
  return public.get_my_card_look();
end;
$$;
revoke execute on function public.save_my_card_look(jsonb) from public, anon;
grant execute on function public.save_my_card_look(jsonb) to authenticated;

-- Öffentlich: das Aussehen einer öffentlichen Karte, mit dem heutigen Stand der Freischaltung
create or replace function public.get_card_look(p_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.card_look_clean(c.look, c.user_id, public.card_look_allowed(c.user_id))
    from public.waitlist_cards c
    join public.profiles p on p.id = c.user_id
   where c.handle = lower(trim(coalesce(p_handle, ''))) and c.is_public
     and not public.ban_active(p.banned, p.banned_until);
$$;
revoke execute on function public.get_card_look(text) from public;
grant execute on function public.get_card_look(text) to anon, authenticated;

-- ---------- Kauf über den App-Server ----------
create or replace function public.service_grant_design_pack(p_uid uuid, p_reason text default 'Gestaltungspaket gekauft')
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_uid) then return false; end if;
  insert into public.design_unlocks (user_id, design, granted_by, reason)
  values (p_uid, 'gestaltung', null, left(coalesce(p_reason, ''), 200))
  on conflict (user_id, design) do update
     set revoked_at = null, revoked_by = null, revoke_seen = false, reason = excluded.reason
   where public.design_unlocks.revoked_at is not null;
  if found then
    insert into public.design_unlock_log (admin_id, user_id, design, action, reason)
    values (null, p_uid, 'gestaltung', 'unlock', left(coalesce(p_reason, ''), 200));
  end if;
  return true;
end;
$$;
revoke execute on function public.service_grant_design_pack(uuid, text) from public, anon, authenticated;
grant execute on function public.service_grant_design_pack(uuid, text) to service_role;

create or replace function public.service_revoke_design_pack(p_uid uuid, p_reason text default 'Kauf erstattet')
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  update public.design_unlocks set revoked_at = now(), revoked_by = null, revoke_seen = false
   where user_id = p_uid and design = 'gestaltung' and revoked_at is null;
  if found then
    insert into public.design_unlock_log (admin_id, user_id, design, action, reason)
    values (null, p_uid, 'gestaltung', 'lock', left(coalesce(p_reason, ''), 200));
    return true;
  end if;
  return false;
end;
$$;
revoke execute on function public.service_revoke_design_pack(uuid, text) from public, anon, authenticated;
grant execute on function public.service_revoke_design_pack(uuid, text) to service_role;

-- ---------- Eigene Musik: Eimer card-audio ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-audio', 'card-audio', true, 10485760, array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/webm'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Anzahl der eigenen Dateien (security definer: eine Zählung in der Regel selbst liefe in eine Schleife)
create or replace function public.my_card_audio_count()
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects o
   where o.bucket_id = 'card-audio' and o.name like (auth.uid()::text || '/%');
$$;
revoke execute on function public.my_card_audio_count() from public, anon;
grant execute on function public.my_card_audio_count() to authenticated;

drop policy if exists "Xyntal eigene Musik hochladen" on storage.objects;
create policy "Xyntal eigene Musik hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'card-audio'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(mp3|m4a|ogg|webm)$')
  and public.card_look_allowed((select auth.uid()))
  and public.my_card_audio_count() < 5
  and coalesce((storage.objects.metadata->>'size')::bigint, 0) <= 10485760);

drop policy if exists "Xyntal eigene Musik lesen" on storage.objects;
create policy "Xyntal eigene Musik lesen" on storage.objects for select to authenticated
using (bucket_id = 'card-audio' and name like ((select auth.uid())::text || '/%'));

drop policy if exists "Xyntal eigene Musik löschen" on storage.objects;
create policy "Xyntal eigene Musik löschen" on storage.objects for delete to authenticated
using (bucket_id = 'card-audio' and name like ((select auth.uid())::text || '/%'));

commit;
