-- Karten-Vorlagen mit eigenem Bild (06.12.2026): Mitglieder mit Plus geben beim Teilen ein Hintergrundbild mit.
-- • Bucket vorlagen-bilder (öffentlich lesbar, je Konto ein Ordner <uid>/, nur WebP bis 3 MB, höchstens 30 Bilder).
-- • Neuer Kartenhintergrund „bild“ (Stufe Plus) mit design.bgimg = Pfad im Bucket. Gültig ist ein Pfad, wenn die Datei
--   existiert und dem Konto gehört oder zu einer sichtbaren Vorlage gehört (private.card_image_ok).
-- • share_card_template(…, p_image), apply_card_template übernimmt bgimg mit dem Hintergrund, der Wächter auf
--   waitlist_cards behält bgimg nur bei gültigem Bild.
-- Baut auf 20261218120000, 20261219120000 und 20261220120000 auf; mehrfach ausführbar.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vorlagen-bilder', 'vorlagen-bilder', true, 3145728, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Xyntal Vorlagenbild hochladen" on storage.objects;
create policy "Xyntal Vorlagenbild hochladen" on storage.objects for insert to authenticated
with check (bucket_id = 'vorlagen-bilder'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.webp$')
  and private.member_active((select auth.uid()))
  and (select count(*) from storage.objects o where o.bucket_id = 'vorlagen-bilder' and (storage.foldername(o.name))[1] = (select auth.uid())::text) < 30
);
drop policy if exists "Xyntal Vorlagenbild entfernen" on storage.objects;
create policy "Xyntal Vorlagenbild entfernen" on storage.objects for delete to authenticated
using (bucket_id = 'vorlagen-bilder' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Xyntal Vorlagenbild lesen" on storage.objects;
create policy "Xyntal Vorlagenbild lesen" on storage.objects for select to authenticated
using (bucket_id = 'vorlagen-bilder' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Gültiges Bild? p_uid null: nur Form und Datei (beim Bauen eines Vorlagen-Designs)
create or replace function private.card_image_ok(p_path text, p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_path, '') ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
     and exists (select 1 from storage.objects o where o.bucket_id = 'vorlagen-bilder' and o.name = p_path)
     and (p_uid is null or split_part(p_path, '/', 1) = p_uid::text
          or exists (select 1 from public.card_templates t where t.design ->> 'bgimg' = p_path and private.card_template_visible(t)))
$$;
revoke execute on function private.card_image_ok(text, uuid) from public;

create or replace function public.card_backgrounds()
returns table (bg text, tier text) language sql immutable set search_path = '' as $$
  select v.bg, v.tier from (values
    ('none', 'free'), ('grain', 'free'), ('dusk', 'free'), ('lines', 'free'),
    ('stardust', 'paid'), ('gridlight', 'paid'), ('veil', 'paid'), ('ripple', 'paid'),
    ('aurora', 'paid'), ('holo', 'paid'), ('smoke', 'paid'), ('horizon', 'paid'), ('constellation', 'paid'),
    ('prism', 'trust4'), ('eclipse', 'trust4'), ('mythos', 'mythic'), ('bild', 'paid'),
    ('m-nebelwald', 'free'), ('m-lichtwald', 'free'), ('m-sakura', 'paid'), ('m-bluetenfeld', 'free'), ('m-skizze', 'paid'), ('m-nachtstadt', 'paid'), ('m-dachterrasse', 'free'), ('m-wueste', 'free'), ('m-ozean', 'free'), ('m-gletscher', 'paid'), ('m-nordlicht', 'paid'), ('m-berggipfel', 'free'), ('m-regenfenster', 'free'), ('m-kosmos', 'paid'), ('m-mond', 'free'), ('m-synthwave', 'paid'), ('m-cyber', 'paid'), ('m-chrom', 'trust4'), ('m-marmor', 'free'), ('m-seide', 'paid'), ('m-rauchfarben', 'paid'), ('m-tinte', 'paid'), ('m-herbst', 'free'), ('m-schnee', 'free'), ('m-kerzen', 'free'), ('m-vinyl', 'paid'), ('m-studio', 'paid'), ('m-code', 'paid'), ('m-schach', 'free'), ('m-koi', 'paid'), ('m-bambus', 'free'), ('m-lavendel', 'free'), ('m-vulkan', 'trust4'), ('m-gewitter', 'paid'), ('m-unterwasser', 'paid'), ('m-papier', 'free'), ('m-beton', 'free'), ('m-glas', 'trust4'), ('m-karten', 'paid'), ('m-sterne', 'paid')
  ) as v(bg, tier);
$$;
revoke execute on function public.card_backgrounds() from public;
grant execute on function public.card_backgrounds() to anon, authenticated;

create or replace function private.card_template_design(p jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  d      jsonb := case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end;
  v_out  jsonb;
  v_hex  text := '^#[0-9A-Fa-f]{6}$';
  v_eff  text;
  v_ban  text;
begin
  if d ->> 'theme' = 'custom' and coalesce(d ->> 'c1', '') ~ v_hex and coalesce(d ->> 'c2', '') ~ v_hex then
    v_out := jsonb_build_object('theme', 'custom', 'c1', d ->> 'c1', 'c2', d ->> 'c2');
  else
    v_out := jsonb_build_object('theme', case when d ->> 'theme' in ('aurora', 'sunset', 'ocean', 'mono') then d ->> 'theme' else 'aurora' end);
  end if;
  v_out := v_out || jsonb_build_object(
    'surface', case when d ->> 'surface' = 'light' then 'light' else 'dark' end,
    'shape', case when d ->> 'shape' = 'rounded' then 'rounded' else 'circle' end,
    'layout', case when d ->> 'layout' = 'center' then 'center' else 'left' end);
  -- Effekt: wie xcard.js – Altdaten ohne effect: fx soft/strong ⇒ tilt
  if d ? 'effect' then
    v_eff := case when exists (select 1 from public.card_effects() e where e.effect = d ->> 'effect') then d ->> 'effect' else 'none' end;
  elsif d ->> 'fx' in ('soft', 'strong') then v_eff := 'tilt';
  else v_eff := 'none';
  end if;
  v_out := v_out || jsonb_build_object('effect', v_eff, 'fx', case when d ->> 'fx' = 'strong' then 'strong' else 'soft' end);
  if d -> 'still' = 'true'::jsonb then v_out := v_out || '{"still": true}'::jsonb; end if;
  v_ban := coalesce(d ->> 'banner', 'theme');
  if v_ban not in ('theme', 'mesh', 'grid', 'dots', 'waves', 'stripes', 'glow', 'solid', 'flow', 'stars', 'pulse', 'scan')
    then v_ban := 'theme'; end if;
  v_out := v_out || jsonb_build_object('banner', v_ban,
    'bg', case when exists (select 1 from public.card_backgrounds() b where b.bg = d ->> 'bg') then d ->> 'bg' else 'none' end);
  if v_out ->> 'bg' = 'bild' then
    if private.card_image_ok(d ->> 'bgimg', null) then v_out := v_out || jsonb_build_object('bgimg', d ->> 'bgimg');
    else v_out := jsonb_set(v_out, '{bg}', '"none"'); end if;
  end if;
  return v_out;
end;
$$;
revoke execute on function private.card_template_design(jsonb) from public;

create or replace function private.guard_card_bg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old  text := 'none';
  v_new  text;
  v_next jsonb;
  v_img  text;
begin
  if new.design is null or jsonb_typeof(new.design) <> 'object' then return new; end if;
  if tg_op = 'UPDATE' and old.design is not null and jsonb_typeof(old.design) = 'object' and old.design ? 'bg' then
    v_old := case when exists (select 1 from public.card_backgrounds() b where b.bg = old.design ->> 'bg')
                  then old.design ->> 'bg' else 'none' end;
    if not (new.design ? 'bg') then
      v_next := new.design || jsonb_build_object('bg', old.design -> 'bg')
                || case when old.design ? 'bgimg' then jsonb_build_object('bgimg', old.design -> 'bgimg') else '{}'::jsonb end;
      if octet_length(v_next::text) <= 1000 then new.design := v_next; end if;
      return new;
    end if;
  end if;
  if not (new.design ? 'bg') then return new; end if;

  v_new := case when jsonb_typeof(new.design -> 'bg') = 'string'
                 and exists (select 1 from public.card_backgrounds() b where b.bg = new.design ->> 'bg')
                then new.design ->> 'bg' else 'none' end;
  if v_new <> v_old and v_new <> 'none'
     and not ((private.card_unlocks(new.user_id) -> 'bgs') ? v_new) then
    v_new := v_old;
  end if;
  -- Eigenes Bild (bg = bild): bgimg muss ein gültiges Bild sein; ohne bgimg gilt das bisherige
  if v_new = 'bild' then
    v_img := case when private.card_image_ok(new.design ->> 'bgimg', new.user_id) then new.design ->> 'bgimg'
                  when v_old = 'bild' and tg_op = 'UPDATE' then old.design ->> 'bgimg' end;
    if v_img is null then v_new := case when v_old = 'bild' then 'none' else v_old end; end if;
  end if;
  new.design := jsonb_set(new.design, '{bg}', to_jsonb(v_new)) - 'bgimg';
  if v_new = 'bild' then new.design := new.design || jsonb_build_object('bgimg', v_img); end if;
  return new;
end;
$$;
revoke execute on function private.guard_card_bg() from public;

drop function if exists public.share_card_template(text, text, text[]);
create or replace function public.share_card_template(p_name text, p_description text default '', p_tags text[] default '{}', p_image text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_tags   text[];
  v_design jsonb;
  v_row    public.card_templates;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'mfa required' using errcode = '42501'; end if;
  if not private.member_active(v_uid) then raise exception 'account not active' using errcode = '42501'; end if;
  select c.design into v_design from public.waitlist_cards c
   where c.user_id = v_uid and coalesce(c.handle, '') <> '' order by c.created_at limit 1;
  if not found then raise exception 'card with handle required' using errcode = 'P0002'; end if;
  v_tags := private.card_template_check_text(p_name, p_description, p_tags);
  -- Eigenes Hintergrundbild (vorher in den Bucket vorlagen-bilder hochgeladen): nur das eigene, nur mit Plus
  if nullif(p_image, '') is not null then
    if not private.card_image_ok(p_image, v_uid) or split_part(p_image, '/', 1) <> v_uid::text then
      raise exception 'invalid image' using errcode = '22023';
    end if;
    if not ((private.card_unlocks(v_uid) -> 'bgs') ? 'bild') then raise exception 'image needs plus' using errcode = '42501'; end if;
    v_design := (case when jsonb_typeof(v_design) = 'object' then v_design else '{}'::jsonb end) || jsonb_build_object('bg', 'bild', 'bgimg', p_image);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('card_templates:' || v_uid::text, 0));
  if (select count(*) from public.card_templates where owner_id = v_uid and status <> 'removed') >= 10 then
    raise exception 'template limit reached' using errcode = '54000';
  end if;
  if (select count(*) from public.card_templates where owner_id = v_uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'template daily limit reached' using errcode = '54000';
  end if;
  insert into public.card_templates (slug, owner_id, name, description, tags, design)
  values (private.card_template_slug(p_name), v_uid, btrim(p_name), btrim(coalesce(p_description, '')), v_tags,
          private.card_template_design(v_design))
  returning * into v_row;
  return private.card_template_json(v_row, v_uid);
end;
$$;
revoke execute on function public.share_card_template(text, text, text[], text) from public, anon;
grant execute on function public.share_card_template(text, text, text[], text) to authenticated;

create or replace function public.apply_card_template(p_id uuid, p_parts text[] default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_t       public.card_templates;
  v_all     text[] := array['colors', 'banner', 'bg', 'effect', 'shape'];
  v_parts   text[];
  v_locked  jsonb;
  v_apply   text[] := '{}';
  v_skip    text[] := '{}';
  v_part    text;
  v_card    bigint;
  v_design  jsonb;
  d         jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'mfa required' using errcode = '42501'; end if;
  select * into v_t from public.card_templates where id = p_id;
  if not found or not (private.card_template_visible(v_t) or (v_t.owner_id = v_uid and v_t.status <> 'removed')) then
    raise exception 'template not found' using errcode = 'P0002';
  end if;
  if p_parts is null then v_parts := v_all;
  else
    select coalesce(array_agg(distinct x), '{}') into v_parts from unnest(p_parts) x;
    if cardinality(v_parts) = 0 or not (v_parts <@ v_all) then raise exception 'invalid parts' using errcode = '22023'; end if;
  end if;
  select c.id, c.design into v_card, v_design from public.waitlist_cards c
   where c.user_id = v_uid order by c.created_at limit 1 for update;
  if not found then raise exception 'card required' using errcode = 'P0002'; end if;

  d := v_t.design;
  v_locked := private.card_template_locked(d, v_uid);
  v_design := case when jsonb_typeof(v_design) = 'object' then v_design else '{}'::jsonb end;
  foreach v_part in array v_parts loop
    if v_locked ? v_part then v_skip := v_skip || v_part; continue; end if;
    v_apply := v_apply || v_part;
    case v_part
      when 'colors' then
        v_design := (v_design - 'theme' - 'c1' - 'c2' - 'surface')
                    || jsonb_strip_nulls(jsonb_build_object('theme', d -> 'theme', 'c1', d -> 'c1', 'c2', d -> 'c2', 'surface', d -> 'surface'));
      when 'banner' then v_design := v_design || jsonb_build_object('banner', d -> 'banner');
      when 'bg' then
        v_design := (v_design - 'bgimg') || jsonb_build_object('bg', d -> 'bg')
                    || case when d ->> 'bg' = 'bild' and d ? 'bgimg' then jsonb_build_object('bgimg', d -> 'bgimg') else '{}'::jsonb end;
      when 'effect' then
        v_design := (v_design - 'effect' - 'fx' - 'still')
                    || jsonb_strip_nulls(jsonb_build_object('effect', d -> 'effect', 'fx', d -> 'fx', 'still', d -> 'still'));
      when 'shape' then v_design := v_design || jsonb_build_object('shape', d -> 'shape', 'layout', d -> 'layout');
    end case;
  end loop;

  if cardinality(v_apply) > 0 then
    if octet_length(v_design::text) > 1000 then raise exception 'design too large' using errcode = '22023'; end if;
    update public.waitlist_cards set design = v_design where id = v_card returning design into v_design;
    insert into public.card_template_uses (template_id, user_id) values (p_id, v_uid) on conflict do nothing;
    if found and (v_t.owner_id is null or v_t.owner_id <> v_uid) then
      update public.card_templates set uses = uses + 1 where id = p_id;
    end if;
  end if;
  return jsonb_build_object('applied', to_jsonb(v_apply), 'skipped', to_jsonb(v_skip), 'design', v_design);
end;
$$;
revoke execute on function public.apply_card_template(uuid, text[]) from public, anon;
grant execute on function public.apply_card_template(uuid, text[]) to authenticated;

commit;
