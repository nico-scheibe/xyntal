-- Vorlagen: zwei Korrekturen an 20261218120000_karten_vorlagen.sql (06.12.2026)
-- • apply_card_template: waitlist_cards.id ist bigint, nicht uuid. Übernehmen brach mit
--   „invalid input syntax for type uuid“ ab.
-- • list_card_templates, Sortierung „Beliebt“: zuerst Likes, dann Nutzungen, dann die feste Reihenfolge (pin).
begin;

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
      when 'bg' then v_design := v_design || jsonb_build_object('bg', d -> 'bg');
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

create or replace function public.list_card_templates(
  p_query text default null, p_source text default 'all', p_access text default 'all', p_tag text default null,
  p_sort text default 'popular', p_limit integer default 24, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_q     text := nullif(btrim(coalesce(p_query, '')), '');
  v_lim   integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_off   integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
  v_items jsonb;
begin
  if coalesce(p_source, 'all') not in ('all', 'official', 'community') or coalesce(p_access, 'all') not in ('all', 'free', 'unlock')
     or coalesce(p_sort, 'popular') not in ('popular', 'new') then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
  if v_q is not null then v_q := '%' || replace(replace(replace(left(v_q, 60), '\', '\\'), '%', '\%'), '_', '\_') || '%'; end if;

  with f as (
    select t.id, t.uses, t.likes, t.pin, t.created_at,
           (select count(*) from jsonb_each_text(private.card_template_part_tiers(t.design)) x(k, v) where v <> 'free') as n_req
      from public.card_templates t
     where private.card_template_visible(t)
       and (coalesce(p_source, 'all') = 'all' or (p_source = 'official') = (t.owner_id is null))
       and (p_tag is null or p_tag = any (t.tags))
       and (v_q is null or t.name ilike v_q or t.description ilike v_q
            or exists (select 1 from public.waitlist_cards c where c.user_id = t.owner_id and c.is_public and c.handle ilike v_q))
  ), g as (
    select f.*, case when coalesce(p_sort, 'popular') = 'popular' then f.likes else 0 end as rk,
           case when coalesce(p_sort, 'popular') = 'popular' then f.uses else 0 end as uk,
           case when coalesce(p_sort, 'popular') = 'popular' then f.pin else 0 end as pk
      from f where coalesce(p_access, 'all') = 'all' or (p_access = 'free') = (f.n_req = 0)
  ), page as (
    select g.id, row_number() over (order by g.rk desc, g.uk desc, g.pk desc, g.created_at desc, g.id) as pos
      from g order by g.rk desc, g.uk desc, g.pk desc, g.created_at desc, g.id limit v_lim offset v_off
  )
  select (select count(*) from g),
         coalesce((select jsonb_agg(private.card_template_json(t, v_uid) order by page.pos)
                     from page join public.card_templates t on t.id = page.id), '[]'::jsonb)
    into v_total, v_items;
  return jsonb_build_object('total', v_total, 'items', v_items);
end;
$$;
revoke execute on function public.list_card_templates(text, text, text, text, text, integer, integer) from public;
grant execute on function public.list_card_templates(text, text, text, text, text, integer, integer) to anon, authenticated;

commit;
