-- Themen für Karten-Vorlagen (nico 06.12.2026: „alle Vorlagen sollen passende Kategorien haben“)
-- • Neue Spalte card_templates.topic: genau ein Thema je Vorlage, neben den Stil-Kategorien in tags.
--   Themen: builder, business, krypto, ecommerce, tech, kreativ, natur, weltraum, alltag, abstrakt.
-- • Alle 240 offiziellen Vorlagen bekommen ihr Thema, Mitglieder-Vorlagen eines aus ihren Kategorien (tech, creative, sonst abstrakt).
-- • list_card_templates(…, p_topic) filtert nach Thema; card_template_json liefert „topic“.
-- • share_card_template(…, p_image, p_topic): Mitglieder wählen beim Teilen ein Thema.
-- Mehrfach ausführbar. Fasst card_backgrounds() nicht an.
begin;

create or replace function public.card_template_topics()
returns setof text language sql immutable set search_path = '' as $$
  select unnest(array['builder', 'business', 'krypto', 'ecommerce', 'tech', 'kreativ', 'natur', 'weltraum', 'alltag', 'abstrakt']);
$$;
revoke execute on function public.card_template_topics() from public;
grant execute on function public.card_template_topics() to anon, authenticated;

create or replace function private.card_template_topic_guess(p_tags text[])
returns text language sql immutable set search_path = '' as $$
  select case when 'tech' = any (coalesce(p_tags, '{}')) then 'tech'
              when 'creative' = any (coalesce(p_tags, '{}')) then 'kreativ'
              else 'abstrakt' end;
$$;
revoke execute on function private.card_template_topic_guess(text[]) from public;

alter table public.card_templates add column if not exists topic text;
update public.card_templates set topic = private.card_template_topic_guess(tags) where topic is null or owner_id is not null and topic not in (select public.card_template_topics());
update public.card_templates set topic = 'abstrakt' where owner_id is null and slug in ('xyntal-abendrot', 'xyntal-absinth', 'xyntal-bernstein', 'xyntal-chrom', 'xyntal-daemmerung', 'xyntal-dunst', 'xyntal-echo', 'xyntal-eis', 'xyntal-flamme', 'xyntal-foto-marmor', 'xyntal-glut', 'xyntal-graphit', 'xyntal-holo', 'xyntal-holografisch', 'xyntal-kirschbluete', 'xyntal-koralle', 'xyntal-kreide', 'xyntal-kristall', 'xyntal-lavendel', 'xyntal-minze', 'xyntal-mitternacht', 'xyntal-nachtblau', 'xyntal-nebelmeer', 'xyntal-neonpink', 'xyntal-olive', 'xyntal-opal', 'xyntal-papier', 'xyntal-perlmutt', 'xyntal-phoenix', 'xyntal-prisma', 'xyntal-rauch', 'xyntal-regenbogen', 'xyntal-rose', 'xyntal-rubin', 'xyntal-sammelkarte', 'xyntal-saphir', 'xyntal-schleier', 'xyntal-schwarzweiss', 'xyntal-seide', 'xyntal-seifenblase', 'xyntal-smaragd', 'xyntal-ultraviolett');
update public.card_templates set topic = 'alltag' where owner_id is null and slug in ('xyntal-espresso', 'xyntal-foto-beton', 'xyntal-foto-dachterrasse', 'xyntal-foto-kerzen', 'xyntal-foto-regenfenster', 'xyntal-foto-schach', 'xyntal-kaffeehaus', 'xyntal-motiv-l-bergsee', 'xyntal-motiv-l-bibliothek', 'xyntal-motiv-l-coworking', 'xyntal-motiv-l-dachgarten', 'xyntal-motiv-l-homeoffice', 'xyntal-motiv-l-joggen', 'xyntal-motiv-l-kaffeepause', 'xyntal-motiv-l-nachtschicht', 'xyntal-motiv-l-notizbuch', 'xyntal-motiv-l-pitch', 'xyntal-motiv-l-polarnacht', 'xyntal-motiv-l-strand', 'xyntal-motiv-l-wuestenstrasse', 'xyntal-motiv-l-zen', 'xyntal-motiv-l-zugfenster', 'xyntal-sand', 'xyntal-zuckerwatte');
update public.card_templates set topic = 'builder' where owner_id is null and slug in ('xyntal-motiv-x-aufstieg', 'xyntal-motiv-x-bauplan', 'xyntal-motiv-x-bruecke', 'xyntal-motiv-x-cremepapier', 'xyntal-motiv-x-glasgarten', 'xyntal-motiv-x-gruendernacht', 'xyntal-motiv-x-isometrie', 'xyntal-motiv-x-kompass', 'xyntal-motiv-x-leuchtturm', 'xyntal-motiv-x-monolith', 'xyntal-motiv-x-mosaik', 'xyntal-motiv-x-netz', 'xyntal-motiv-x-origami', 'xyntal-motiv-x-petrolwelle', 'xyntal-motiv-x-polar', 'xyntal-motiv-x-prototyp', 'xyntal-motiv-x-sternbild', 'xyntal-motiv-x-ursprung', 'xyntal-motiv-x-werkbank', 'xyntal-motiv-x-whiteboard');
update public.card_templates set topic = 'business' where owner_id is null and slug in ('xyntal-motiv-b-anzug', 'xyntal-motiv-b-chart', 'xyntal-motiv-b-fueller', 'xyntal-motiv-b-glasturm', 'xyntal-motiv-b-gold', 'xyntal-motiv-b-hafen', 'xyntal-motiv-b-handschlag', 'xyntal-motiv-b-konferenz', 'xyntal-motiv-b-lobby', 'xyntal-motiv-b-marmorbuero', 'xyntal-motiv-b-penthouse', 'xyntal-motiv-b-schreibtisch', 'xyntal-motiv-b-skyline', 'xyntal-motiv-b-weltkarte');
update public.card_templates set topic = 'ecommerce' where owner_id is null and slug in ('xyntal-motiv-e-juwel', 'xyntal-motiv-e-kaffee', 'xyntal-motiv-e-lager', 'xyntal-motiv-e-markt', 'xyntal-motiv-e-mode', 'xyntal-motiv-e-pakete', 'xyntal-motiv-e-parfum', 'xyntal-motiv-e-pastell', 'xyntal-motiv-e-schaufenster', 'xyntal-motiv-e-sneaker', 'xyntal-motiv-e-studio', 'xyntal-motiv-e-unboxing', 'xyntal-motiv-e-versand', 'xyntal-motiv-e-warenkorb');
update public.card_templates set topic = 'kreativ' where owner_id is null and slug in ('xyntal-arcade', 'xyntal-atelier', 'xyntal-bauhaus', 'xyntal-foto-chrom', 'xyntal-foto-glas', 'xyntal-foto-karten', 'xyntal-foto-papier', 'xyntal-foto-rauchfarben', 'xyntal-foto-seide', 'xyntal-foto-skizze', 'xyntal-foto-studio', 'xyntal-foto-synthwave', 'xyntal-foto-tinte', 'xyntal-foto-vinyl', 'xyntal-messing', 'xyntal-miami', 'xyntal-motiv-c-atelier', 'xyntal-motiv-c-bauhaus', 'xyntal-motiv-c-farbspritzer', 'xyntal-motiv-c-holo', 'xyntal-motiv-c-kamera', 'xyntal-motiv-c-musik', 'xyntal-motiv-c-neonschild', 'xyntal-motiv-c-tinte', 'xyntal-motiv-c-ton', 'xyntal-motiv-c-typo', 'xyntal-papierflieger', 'xyntal-schallwelle', 'xyntal-schraffur', 'xyntal-skizze', 'xyntal-studio', 'xyntal-synthwave', 'xyntal-tinte');
update public.card_templates set topic = 'krypto' where owner_id is null and slug in ('xyntal-motiv-k-blockkette', 'xyntal-motiv-k-bulle', 'xyntal-motiv-k-defi', 'xyntal-motiv-k-hologramm', 'xyntal-motiv-k-kerzen', 'xyntal-motiv-k-kristall', 'xyntal-motiv-k-ledger', 'xyntal-motiv-k-matrix', 'xyntal-motiv-k-mining', 'xyntal-motiv-k-mond', 'xyntal-motiv-k-muenze', 'xyntal-motiv-k-pixel', 'xyntal-motiv-k-quanten', 'xyntal-motiv-k-tresor', 'xyntal-motiv-k-wal');
update public.card_templates set topic = 'natur' where owner_id is null and slug in ('xyntal-eisnacht', 'xyntal-fjord', 'xyntal-foto-bambus', 'xyntal-foto-berggipfel', 'xyntal-foto-bluetenfeld', 'xyntal-foto-gewitter', 'xyntal-foto-gletscher', 'xyntal-foto-herbst', 'xyntal-foto-koi', 'xyntal-foto-lavendel', 'xyntal-foto-lichtwald', 'xyntal-foto-nebelwald', 'xyntal-foto-nordlicht', 'xyntal-foto-ozean', 'xyntal-foto-sakura', 'xyntal-foto-schnee', 'xyntal-foto-unterwasser', 'xyntal-foto-vulkan', 'xyntal-foto-wueste', 'xyntal-gewitter', 'xyntal-gletscher', 'xyntal-lagune', 'xyntal-morgenlicht', 'xyntal-nordkap', 'xyntal-polarlicht', 'xyntal-polarnacht', 'xyntal-salbei', 'xyntal-teich', 'xyntal-tiefsee', 'xyntal-vulkan', 'xyntal-wald', 'xyntal-wellen', 'xyntal-wuestennacht');
update public.card_templates set topic = 'tech' where owner_id is null and slug in ('xyntal-blaupause', 'xyntal-code', 'xyntal-cyber', 'xyntal-foto-code', 'xyntal-foto-cyber', 'xyntal-foto-nachtstadt', 'xyntal-gitterlicht', 'xyntal-laser', 'xyntal-monitor', 'xyntal-motiv-t-chip', 'xyntal-motiv-t-drohne', 'xyntal-motiv-t-glasfaser', 'xyntal-motiv-t-ki', 'xyntal-motiv-t-labor', 'xyntal-motiv-t-platine', 'xyntal-motiv-t-rechenzentrum', 'xyntal-motiv-t-roboter', 'xyntal-motiv-t-satellit', 'xyntal-motiv-t-terminal', 'xyntal-motiv-t-vr', 'xyntal-motiv-t-weltraum', 'xyntal-neonhorizont', 'xyntal-netzwerk', 'xyntal-pixel', 'xyntal-raster', 'xyntal-schiefer', 'xyntal-serverraum', 'xyntal-terminal');
update public.card_templates set topic = 'weltraum' where owner_id is null and slug in ('xyntal-astronom', 'xyntal-blutmond', 'xyntal-ereignishorizont', 'xyntal-finsternis', 'xyntal-foto-kosmos', 'xyntal-foto-mond', 'xyntal-foto-sterne', 'xyntal-galaxie', 'xyntal-hyperraum', 'xyntal-legende', 'xyntal-milchstrasse', 'xyntal-mythos', 'xyntal-nachtflug', 'xyntal-orion', 'xyntal-sonnenfinsternis', 'xyntal-sternbild', 'xyntal-sternenstaub');
alter table public.card_templates alter column topic set default 'abstrakt';
alter table public.card_templates alter column topic set not null;
alter table public.card_templates drop constraint if exists card_templates_topic_check;
alter table public.card_templates add constraint card_templates_topic_check
  check (topic in ('builder', 'business', 'krypto', 'ecommerce', 'tech', 'kreativ', 'natur', 'weltraum', 'alltag', 'abstrakt'));
create index if not exists card_templates_topic_idx on public.card_templates (topic);

create or replace function private.card_template_json(t public.card_templates, p_uid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'tags', to_jsonb(t.tags), 'topic', t.topic,
    'design', t.design, 'official', t.owner_id is null,
    'creator', (select jsonb_build_object('handle', c.handle, 'name', c.name)
                  from public.waitlist_cards c
                 where t.owner_id is not null and c.user_id = t.owner_id and c.is_public and coalesce(c.handle, '') <> ''
                 order by c.created_at limit 1),
    'uses', t.uses, 'likes', t.likes,
    'liked', p_uid is not null and exists (select 1 from public.card_template_likes l where l.template_id = t.id and l.user_id = p_uid),
    'mine', p_uid is not null and t.owner_id = p_uid,
    'requires', coalesce((select jsonb_agg(distinct v) from jsonb_each_text(private.card_template_part_tiers(t.design)) x(k, v)
                           where v <> 'free'), '[]'::jsonb),
    'locked', private.card_template_locked(t.design, p_uid),
    'created_at', t.created_at)
  || case when p_uid is not null and t.owner_id = p_uid then jsonb_build_object('status', t.status) else '{}'::jsonb end;
$$;
revoke execute on function private.card_template_json(public.card_templates, uuid) from public;

drop function if exists public.list_card_templates(text, text, text, text, text, integer, integer);
create or replace function public.list_card_templates(
  p_query text default null, p_source text default 'all', p_access text default 'all', p_tag text default null,
  p_sort text default 'popular', p_limit integer default 24, p_offset integer default 0, p_topic text default null)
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
       and (p_topic is null or t.topic = p_topic)
       and (v_q is null or t.name ilike v_q or t.description ilike v_q or t.topic ilike v_q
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
revoke execute on function public.list_card_templates(text, text, text, text, text, integer, integer, text) from public;
grant execute on function public.list_card_templates(text, text, text, text, text, integer, integer, text) to anon, authenticated;

drop function if exists public.share_card_template(text, text, text[], text);
create or replace function public.share_card_template(p_name text, p_description text default '', p_tags text[] default '{}', p_image text default null, p_topic text default null)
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
  if p_topic is not null and p_topic not in (select public.card_template_topics()) then
    raise exception 'invalid topic' using errcode = '22023';
  end if;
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
  insert into public.card_templates (slug, owner_id, name, description, tags, topic, design)
  values (private.card_template_slug(p_name), v_uid, btrim(p_name), btrim(coalesce(p_description, '')), v_tags,
          coalesce(p_topic, private.card_template_topic_guess(v_tags)),
          private.card_template_design(v_design))
  returning * into v_row;
  return private.card_template_json(v_row, v_uid);
end;
$$;
revoke execute on function public.share_card_template(text, text, text[], text, text) from public, anon;
grant execute on function public.share_card_template(text, text, text[], text, text) to authenticated;

commit;
