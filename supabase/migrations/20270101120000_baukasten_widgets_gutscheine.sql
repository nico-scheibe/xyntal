-- Baukasten der Profilseite, Ausbau: Widgets für jede Richtung, Premium-Designs im Gestaltungspaket, Gutscheine.
--
-- • page_check (Seite Version 2) kennt die neuen Abschnitte aus profile-kit.js: timer (Countdown), products, pricing,
--   booking, team, logos, reviews, stack, repos, terminal, gallery, bars. Listen werden für jeden Abschnitt gleich
--   geprüft (Bilder aus dem eigenen Ordner, Links https, Zahlen 0–100), der Countdown braucht einen ISO-Zeitpunkt in UTC.
-- • Theme: neuer Schlüssel 'fx' (Hintergrund-Effekt). Die Premium-Themes luxe, aurora, holo, noir und jeder Effekt
--   gehören zum Gestaltungspaket: nur mit Kauf (design_unlocks 'gestaltung') oder als Admin, NICHT mit Plus.
-- • Gestaltungspaket allgemein (Schriften, Effekte, Musik der Karte): ebenfalls nur noch Kauf oder Admin
--   (card_look_allowed). Wunsch nico 07.12.2026: „Kauf-Pakete nur als Admin oder als Kauf“.
-- • Gutscheine: Admins erstellen Codes (admin_create_design_voucher), sehen sie (admin_design_vouchers) und sperren sie
--   (admin_revoke_design_voucher). Wer einen Code einlöst (redeem_design_voucher), bekommt das Gestaltungspaket.
-- • get_my_design_pack(): { allowed, pack, admin } für den Baukasten.
--
-- Nach 20261231130000_app_seite_baukasten.sql ausführen. Darf mehrfach laufen.
-- Test: tests/baukasten_widgets_gutscheine.sql
begin;

-- ---------- Wer darf das Gestaltungspaket nutzen? Kauf (oder Gutschein) oder Admin; nie gesperrt ----------
create or replace function public.design_pack_ok(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (coalesce(p.is_admin, false) or exists (select 1 from public.design_unlocks d
                             where d.user_id = p_uid and d.design = 'gestaltung' and d.revoked_at is null))
                          and not public.ban_active(p.banned, p.banned_until)
                     from public.profiles p where p.id = p_uid), false);
$$;
revoke execute on function public.design_pack_ok(uuid) from public, anon, authenticated;

-- Aussehen der Karte (20261228120000): dieselbe Regel, Plus allein reicht nicht mehr
create or replace function public.card_look_allowed(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.design_pack_ok(p_uid);
$$;
revoke execute on function public.card_look_allowed(uuid) from public, anon;
grant execute on function public.card_look_allowed(uuid) to authenticated;

create or replace function public.get_my_design_pack()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'allowed', public.design_pack_ok(auth.uid()),
    'admin', coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false),
    'pack', exists (select 1 from public.design_unlocks d where d.user_id = auth.uid() and d.design = 'gestaltung' and d.revoked_at is null));
$$;
revoke execute on function public.get_my_design_pack() from public, anon;
grant execute on function public.get_my_design_pack() to authenticated;

-- ---------- Seite prüfen ----------
create or replace function public.page_check(p_page jsonb, p_uid uuid, p_template boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_theme jsonb;
  v_sec jsonb;
  v_props jsonb;
  v_item jsonb;
  v_key text;
  v_type text;
  v_paid boolean;
  v_canvas int := 0;
  v_code int := 0;
  v_ids text[] := '{}';
  v_txt text;
  v_reason text;
  v_src text;
  v_pack boolean;
  v_max int;
begin
  if jsonb_typeof(p_page) <> 'object' then raise exception 'page must be an object' using errcode = '22023'; end if;
  if coalesce(p_page->>'v', '') <> '2' then
    perform public.page_check_v1(p_page, p_uid, p_template);
    return;
  end if;
  -- Vorlagen-Galerie teilt nur freie Seiten
  if p_template then raise exception 'template must be a free page' using errcode = '22023'; end if;
  if octet_length(p_page::text) > 60000 then raise exception 'page too large' using errcode = '54000'; end if;
  if exists (select 1 from jsonb_object_keys(p_page) k where k not in ('v', 'theme', 'sections', 'css')) then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  v_paid := coalesce((select coalesce(p.is_premium, false) or coalesce(p.is_admin, false) from public.profiles p where p.id = p_uid), false);

  -- Theme: Voreinstellung und Werte aus festen Listen (wie THEMES, FONTS … in profile-kit.js), Farben als #rrggbb
  v_theme := coalesce(p_page->'theme', '{}'::jsonb);
  if jsonb_typeof(v_theme) <> 'object' then raise exception 'invalid theme' using errcode = '22023'; end if;
  for v_key in select jsonb_object_keys(v_theme) loop
    if v_key in ('bg', 'surface', 'text', 'accent', 'accent2') then
      if coalesce(v_theme->>v_key, '') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid theme' using errcode = '22023'; end if;
    elsif v_key in ('preset', 'font', 'radius', 'density', 'width', 'motion', 'fx') then
      if coalesce(v_theme->>v_key, '') !~ '^[a-z]{1,16}$' then raise exception 'invalid theme' using errcode = '22023'; end if;
    else
      raise exception 'invalid theme' using errcode = '22023';
    end if;
  end loop;

  -- Gestaltungspaket: Premium-Themes und Hintergrund-Effekte nur mit Kauf oder als Admin (nicht mit Plus)
  if coalesce(v_theme->>'preset', '') in ('luxe', 'aurora', 'holo', 'noir') or coalesce(v_theme->>'fx', 'none') <> 'none' then
    v_pack := public.design_pack_ok(p_uid);
    if not v_pack then raise exception 'design pack needed' using errcode = '42501'; end if;
  end if;

  -- Eigenes CSS
  if coalesce(p_page->>'css', '') <> '' then
    if jsonb_typeof(p_page->'css') <> 'string' or char_length(p_page->>'css') > 12000 then
      raise exception 'invalid css' using errcode = '22023';
    end if;
    if not v_paid then raise exception 'custom css needs plus' using errcode = '42501'; end if;
    if (p_page->>'css') ~* '(@import|@font-face|@namespace|url[[:space:]]*\(|image-set|expression[[:space:]]*\(|javascript:|-moz-binding|behavior[[:space:]]*:|</)' then
      raise exception 'invalid css' using errcode = '22023';
    end if;
  end if;

  -- Abschnitte
  if jsonb_typeof(p_page->'sections') <> 'array' or jsonb_array_length(p_page->'sections') > 40 then
    raise exception 'invalid section list' using errcode = '22023';
  end if;
  for v_sec in select * from jsonb_array_elements(p_page->'sections') loop
    if jsonb_typeof(v_sec) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
    v_type := coalesce(v_sec->>'type', '');
    if v_type not in ('hero', 'about', 'duo', 'skills', 'links', 'text', 'showcase', 'timeline', 'stats', 'faq', 'cta', 'embed', 'spacer', 'canvas', 'code',
                      'timer', 'products', 'pricing', 'booking', 'team', 'logos', 'reviews', 'stack', 'repos', 'terminal', 'gallery', 'bars') then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_object_keys(v_sec) k where k not in ('id', 'type', 'variant', 'hidden', 'bg', 'pad', 'align', 'anim', 'name', 'props')) then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    if coalesce(v_sec->>'id', '') !~ '^[a-z0-9]{4,24}$' or (v_sec->>'id') = any (v_ids) then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    v_ids := v_ids || (v_sec->>'id');
    if coalesce(v_sec->>'variant', '') !~ '^[a-z]{0,12}$' or coalesce(v_sec->>'bg', '') !~ '^[a-z]{0,10}$'
       or coalesce(v_sec->>'pad', '') !~ '^[a-z]{0,4}$' or coalesce(v_sec->>'align', '') !~ '^[a-z]{0,10}$'
       or coalesce(v_sec->>'anim', '') !~ '^[a-z]{0,10}$' or coalesce(v_sec->>'name', '') !~ '^([a-z][a-z0-9-]{0,23})?$'
       or (v_sec ? 'hidden' and jsonb_typeof(v_sec->'hidden') not in ('boolean', 'null')) then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    v_props := coalesce(v_sec->'props', '{}'::jsonb);
    if jsonb_typeof(v_props) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
    -- Texte: höchstens 2000 Zeichen je Feld (Code und freie Fläche haben eigene Grenzen)
    if v_type not in ('code', 'canvas') and exists (
         select 1 from jsonb_path_query(v_props, 'strict $.** ? (@.type() == "string")') x where char_length(x #>> '{}') > 2000) then
      raise exception 'invalid section' using errcode = '22023';
    end if;

    -- Listen: höchstens 12 Einträge (Zahlen und Pakete 6, Tech-Stack 24); Bilder nur aus dem eigenen Ordner, Links nur https
    if v_props ? 'items' then
      v_max := case v_type when 'stats' then 6 when 'pricing' then 6 when 'stack' then 24 else 12 end;
      if jsonb_typeof(v_props->'items') <> 'array' or jsonb_array_length(v_props->'items') > v_max then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      for v_item in select * from jsonb_array_elements(v_props->'items') loop
        if jsonb_typeof(v_item) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
        -- Bilder nur aus dem eigenen Ordner (wie Bilder der freien Seite)
        v_src := coalesce(v_item->>'src', '');
        if v_src <> '' and v_src !~ ('^(s/)?' || p_uid::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif)$') then
          raise exception 'invalid image' using errcode = '22023';
        end if;
        if coalesce(v_item->>'url', '') <> '' and ((v_item->>'url') !~* '^https?://[^[:space:]]{3,}$' or char_length(v_item->>'url') > 500) then
          raise exception 'invalid section url' using errcode = '22023';
        end if;
        -- Zahlen (Sterne, Prozent): nur ganze Zahlen 0 bis 100
        if exists (select 1 from jsonb_each(v_item) e where jsonb_typeof(e.value) = 'number'
                    and (e.value::numeric <> trunc(e.value::numeric) or e.value::numeric < 0 or e.value::numeric > 100)) then
          raise exception 'invalid section' using errcode = '22023';
        end if;
        if exists (select 1 from jsonb_each(v_item) e where jsonb_typeof(e.value) not in ('string', 'number', 'boolean', 'null')) then
          raise exception 'invalid section' using errcode = '22023';
        end if;
      end loop;
    end if;
    if v_type in ('cta', 'booking', 'timer') and coalesce(v_props->>'url', '') <> '' and ((v_props->>'url') !~* '^https?://[^[:space:]]{3,}$' or char_length(v_props->>'url') > 500) then
      raise exception 'invalid section url' using errcode = '22023';
    end if;
    -- Countdown: Zeitpunkt als ISO in UTC
    if v_type = 'timer' and coalesce(v_props->>'until', '') <> ''
       and (v_props->>'until') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]{1,3})?)?Z$' then
      raise exception 'invalid section' using errcode = '22023';
    end if;
    if v_type = 'embed' and coalesce(v_props->>'provider', '') <> '' then
      if not ((v_props->>'provider' = 'youtube' and coalesce(v_props->>'eid', '') ~ '^[A-Za-z0-9_-]{11}$')
           or (v_props->>'provider' = 'vimeo' and coalesce(v_props->>'eid', '') ~ '^[0-9]{6,12}$')
           or (v_props->>'provider' = 'spotify' and coalesce(v_props->>'eid', '') ~ '^(track|album|playlist|episode|show|artist)/[A-Za-z0-9]{22}$')) then
        raise exception 'invalid embed' using errcode = '22023';
      end if;
      -- Video / Musik nur als eigenes Projekt (Community-Richtlinien, Regel 8)
      if coalesce(v_props->>'own', '') <> 'true' then raise exception 'embed not confirmed as own content' using errcode = '22023'; end if;
    end if;
    if v_type = 'canvas' then
      v_canvas := v_canvas + 1;
      if v_canvas > 1 or jsonb_typeof(v_props->'page') <> 'object' or coalesce(v_props->'page'->>'v', '') = '2' then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      perform public.page_check_v1(v_props->'page', p_uid, false);
    end if;
    if v_type = 'code' then
      v_code := v_code + 1;
      if not v_paid then raise exception 'custom code needs plus' using errcode = '42501'; end if;
      if v_code > 3 or jsonb_typeof(coalesce(v_props->'html', '""'::jsonb)) <> 'string' or char_length(coalesce(v_props->>'html', '')) > 16000 then
        raise exception 'invalid section' using errcode = '22023';
      end if;
    end if;
  end loop;

  -- Inhaltsfilter über alle Texte der Abschnitte (nur wenn die Funktion installiert ist)
  if to_regprocedure('public.content_problem(text)') is not null then
    select string_agg(x #>> '{}', E'\n') into v_txt
      from jsonb_path_query(p_page->'sections', 'lax $[*].props.** ? (@.type() == "string")') x;
    execute 'select public.content_problem($1)' into v_reason using coalesce(v_txt, '');
    if v_reason is not null then
      raise exception 'XYNTAL_MODERATION:%', v_reason using errcode = 'P0001';
    end if;
  end if;
end;
$$;
revoke execute on function public.page_check(jsonb, uuid, boolean) from public, anon, authenticated;

-- ---------- Gutscheine ----------
create table if not exists public.design_vouchers (
  code text primary key check (code ~ '^XY-[A-Z2-9]{4}-[A-Z2-9]{4}$'),
  design text not null default 'gestaltung' check (design = 'gestaltung'),
  max_uses int not null default 1 check (max_uses between 1 and 1000),
  uses int not null default 0,
  expires_at timestamptz,
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid
);
alter table public.design_vouchers enable row level security;
revoke all on public.design_vouchers from anon, authenticated;

create table if not exists public.design_voucher_uses (
  code text not null references public.design_vouchers(code) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (code, user_id)
);
alter table public.design_voucher_uses enable row level security;
revoke all on public.design_voucher_uses from anon, authenticated;

-- Fehlversuche beim Einlösen (gegen Raten): höchstens 10 je Stunde und Konto
create table if not exists public.design_voucher_fails (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists design_voucher_fails_user on public.design_voucher_fails (user_id, created_at);
alter table public.design_voucher_fails enable row level security;
revoke all on public.design_voucher_fails from anon, authenticated;

-- Neuer Code (Admin): p_uses Einlösungen, p_days Tage gültig (null = unbegrenzt), Notiz für die Übersicht
create or replace function public.admin_create_design_voucher(p_uses int default 1, p_days int default null, p_note text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i int;
  v_row public.design_vouchers;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Nur für Admins.' using errcode = '42501';
  end if;
  if coalesce(p_uses, 1) not between 1 and 1000 or (p_days is not null and p_days not between 1 and 3650) then
    raise exception 'XYNTAL_VOUCHER:invalid' using errcode = '22023';
  end if;
  loop
    v_code := 'XY-';
    for v_i in 1..8 loop
      v_code := v_code || substr(v_abc, 1 + floor(random() * 32)::int, 1);
      if v_i = 4 then v_code := v_code || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.design_vouchers where code = v_code);
  end loop;
  insert into public.design_vouchers (code, max_uses, expires_at, note, created_by)
    values (v_code, coalesce(p_uses, 1), case when p_days is null then null else now() + make_interval(days => p_days) end,
            left(regexp_replace(btrim(coalesce(p_note, '')), '[[:cntrl:]]', '', 'g'), 200), auth.uid())
    returning * into v_row;
  return jsonb_build_object('code', v_row.code, 'max_uses', v_row.max_uses, 'expires_at', v_row.expires_at, 'note', v_row.note);
end;
$$;
revoke execute on function public.admin_create_design_voucher(int, int, text) from public, anon;
grant execute on function public.admin_create_design_voucher(int, int, text) to authenticated;

-- Übersicht (Admin): die letzten 50 Codes mit Stand
create or replace function public.admin_design_vouchers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Nur für Admins.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code', v.code, 'uses', v.uses, 'max_uses', v.max_uses, 'expires_at', v.expires_at,
                     'note', v.note, 'created_at', v.created_at, 'revoked', v.revoked_at is not null,
                     'handles', coalesce((select jsonb_agg(c.handle order by u.created_at) from public.design_voucher_uses u
                                           left join public.waitlist_cards c on c.user_id = u.user_id where u.code = v.code), '[]'::jsonb))
                     order by v.created_at desc)
                   from (select * from public.design_vouchers order by created_at desc limit 50) v), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_design_vouchers() from public, anon;
grant execute on function public.admin_design_vouchers() to authenticated;

-- Code sperren (Admin). Schon eingelöste Pakete bleiben (Rücknahme: lock <Konto> gestaltung)
create or replace function public.admin_revoke_design_voucher(p_code text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Nur für Admins.' using errcode = '42501';
  end if;
  update public.design_vouchers set revoked_at = now(), revoked_by = auth.uid()
    where code = upper(btrim(coalesce(p_code, ''))) and revoked_at is null;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;
revoke execute on function public.admin_revoke_design_voucher(text) from public, anon;
grant execute on function public.admin_revoke_design_voucher(text) to authenticated;

-- Einlösen (Konto): schaltet das Gestaltungspaket frei. Antwort { ok, already } oder { ok: false, error: invalid|used|too_many }.
-- Kein raise bei falschen Codes: sonst fiele der Eintrag in design_voucher_fails mit zurück.
create or replace function public.redeem_design_voucher(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]]', '', 'g'));
  v_row public.design_vouchers;
  v_banned boolean;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select public.ban_active(p.banned, p.banned_until) into v_banned from public.profiles p where p.id = v_uid;
  if coalesce(v_banned, false) then raise exception 'account banned' using errcode = '42501'; end if;
  if (select count(*) from public.design_voucher_fails f where f.user_id = v_uid and f.created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  if v_code !~ '^XY-' and v_code ~ '^[A-Z2-9]{8}$' then v_code := 'XY-' || left(v_code, 4) || '-' || right(v_code, 4); end if;
  if v_code ~ '^XY[A-Z2-9]{8}$' then v_code := 'XY-' || substr(v_code, 3, 4) || '-' || right(v_code, 4); end if;
  select * into v_row from public.design_vouchers v where v.code = v_code for update;
  if not found or v_row.revoked_at is not null or (v_row.expires_at is not null and v_row.expires_at < now()) then
    insert into public.design_voucher_fails (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if exists (select 1 from public.design_unlocks d where d.user_id = v_uid and d.design = 'gestaltung' and d.revoked_at is null) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  if exists (select 1 from public.design_voucher_uses u where u.code = v_code and u.user_id = v_uid) or v_row.uses >= v_row.max_uses then
    insert into public.design_voucher_fails (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'error', 'used');
  end if;
  insert into public.design_voucher_uses (code, user_id) values (v_code, v_uid);
  update public.design_vouchers set uses = uses + 1 where code = v_code;
  insert into public.design_unlocks (user_id, design, granted_by, reason, created_at, revoked_at, revoked_by, revoke_seen)
    values (v_uid, 'gestaltung', v_row.created_by, 'Gutschein ' || v_code, now(), null, null, false)
    on conflict (user_id, design) do update set granted_by = excluded.granted_by, reason = excluded.reason,
      created_at = excluded.created_at, revoked_at = null, revoked_by = null, revoke_seen = false;
  insert into public.design_unlock_log (admin_id, user_id, design, action, reason)
    values (v_row.created_by, v_uid, 'gestaltung', 'unlock', 'Gutschein ' || v_code);
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;
revoke execute on function public.redeem_design_voucher(text) from public, anon;
grant execute on function public.redeem_design_voucher(text) to authenticated;

commit;
