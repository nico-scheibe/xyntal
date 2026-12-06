-- Vorlagen: „Nutzungen“ zählen nur, wer den Look gerade auf seiner Karte hat (06.12.2026, Wunsch von nico).
-- • card_template_uses heißt jetzt: Konto nutzt die Vorlage aktuell. Ändert ein Konto danach das Aussehen seiner Karte
--   (Farben, Banner, Hintergrund, Effekt, Form), fallen seine Einträge weg; übernimmt es eine andere Vorlage, zählt nur die neue.
-- • card_templates.uses wird per Trigger aus diesen Einträgen geführt (eigene Vorlage zählt nicht).
-- • Bestand: je Konto nur die zuletzt übernommene Vorlage, und nur wenn Farben und Hintergrund der Karte noch passen.
-- Baut auf 20261221120000 auf; mehrfach ausführbar.
begin;

-- Das Aussehen einer Karte (ohne Reihenfolge, Ausblendungen und Personendaten)
create or replace function private.card_look(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(d) = 'object' then
    jsonb_strip_nulls(jsonb_build_object('theme', d -> 'theme', 'c1', d -> 'c1', 'c2', d -> 'c2', 'surface', d -> 'surface',
      'banner', d -> 'banner', 'bg', d -> 'bg', 'bgimg', d -> 'bgimg', 'effect', d -> 'effect', 'fx', d -> 'fx',
      'shape', d -> 'shape', 'layout', d -> 'layout'))
  else '{}'::jsonb end
$$;
revoke execute on function private.card_look(jsonb) from public;

-- Aussehen geändert ⇒ keine aktuelle Nutzung mehr
create or replace function private.card_template_use_end()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.card_template_uses where user_id = old.user_id;
    return old;
  end if;
  if private.card_look(old.design) is distinct from private.card_look(new.design) then
    delete from public.card_template_uses where user_id = new.user_id;
  end if;
  return new;
end;
$$;
revoke execute on function private.card_template_use_end() from public;
drop trigger if exists waitlist_cards_template_use on public.waitlist_cards;
create trigger waitlist_cards_template_use after update of design or delete on public.waitlist_cards
  for each row execute function private.card_template_use_end();

-- Zähler folgt den Einträgen (eigene Vorlage zählt nicht)
create or replace function private.card_template_use_count()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.card_templates set uses = uses + 1 where id = new.template_id and owner_id is distinct from new.user_id;
    return new;
  end if;
  update public.card_templates set uses = greatest(uses - 1, 0) where id = old.template_id and owner_id is distinct from old.user_id;
  return old;
end;
$$;
revoke execute on function private.card_template_use_count() from public;
drop trigger if exists card_template_uses_count on public.card_template_uses;
create trigger card_template_uses_count after insert or delete on public.card_template_uses
  for each row execute function private.card_template_use_count();

-- Bestand bereinigen: je Konto die zuletzt übernommene Vorlage, wenn Farben und Hintergrund noch passen
delete from public.card_template_uses u
 where exists (select 1 from public.card_template_uses n where n.user_id = u.user_id
                and (n.created_at, n.template_id::text) > (u.created_at, u.template_id::text));
delete from public.card_template_uses u
 using public.card_templates t
 where t.id = u.template_id
   and not exists (
     select 1 from public.waitlist_cards c
      where c.user_id = u.user_id and jsonb_typeof(c.design) = 'object'
        and coalesce(c.design ->> 'theme', '') = coalesce(t.design ->> 'theme', '')
        and (t.design ->> 'theme' <> 'custom' or (lower(c.design ->> 'c1') = lower(t.design ->> 'c1') and lower(c.design ->> 'c2') = lower(t.design ->> 'c2')))
        and coalesce(c.design ->> 'bg', 'none') = coalesce(t.design ->> 'bg', 'none'));
update public.card_templates t
   set uses = (select count(*) from public.card_template_uses u where u.template_id = t.id and u.user_id is distinct from t.owner_id)
 where uses is distinct from (select count(*) from public.card_template_uses u where u.template_id = t.id and u.user_id is distinct from t.owner_id);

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
    -- Aktuelle Nutzung: die Änderung der Karte hat alte Einträge schon entfernt (Trigger), der Zähler folgt per Trigger
    insert into public.card_template_uses (template_id, user_id) values (p_id, v_uid)
    on conflict (template_id, user_id) do update set created_at = now();
  end if;
  return jsonb_build_object('applied', to_jsonb(v_apply), 'skipped', to_jsonb(v_skip), 'design', v_design);
end;
$$;
revoke execute on function public.apply_card_template(uuid, text[]) from public, anon;
grant execute on function public.apply_card_template(uuid, text[]) to authenticated;

commit;
