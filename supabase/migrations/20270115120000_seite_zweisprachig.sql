-- Profilseite zweisprachig (nico 10.12.2026): Jeder Text der Baukasten-Seite kann eine englische Fassung haben.
-- Besucher mit Englisch auf xyntal.com sehen sie, sonst die deutsche (public/profile-kit.js localize/localizeCard, u.js).
--
-- Format (Seite v 2):
--   sections[].en   englische Fassung einzelner props des Abschnitts, z. B. { "title": "What I do", "items": [...] };
--                   nur Felder, die props auch hat. Was fehlt, bleibt deutsch. Englisch gilt: props || en.
--   en              englische Profiltexte der Karte: { headline ≤ 120, about ≤ 1500, offer ≤ 600, seek ≤ 600,
--                   pitch ≤ 120, links: { "<link-id>": "Titel ≤ 60" } }.
-- Prüfung: page_check prüft die Seite zweimal, einmal deutsch (ohne en) und einmal englisch (props || en), jeweils mit
-- page_check_base – der bisherigen page_check aus 20270113120000_seite_wirkung.sql, nur umbenannt. So gelten für die
-- englische Fassung genau dieselben Regeln (Felder, Längen, Links, Plus für Code, Inhaltsfilter, unter 18). Die
-- englischen Profiltexte laufen durch content_problem wie die Abschnitte.
-- Ohne en ruft page_check direkt page_check_base: bestehende Seiten verhalten sich wie bisher.
-- Wer die Regeln der Abschnitte ändert, ändert ab jetzt page_check_base (von der Fassung in 20270113120000 ausgehen).
-- Darf mehrfach laufen. Nach 20270113120000_seite_wirkung.sql (und 20270114120000) ausführen.
-- Test: tests/seite_zweisprachig.sql
-- Rückgängig: drop function public.page_check(jsonb, uuid, boolean);
--             alter function public.page_check_base(jsonb, uuid, boolean) rename to page_check;
--             (vorher en aus allen Seiten entfernen, sonst bestehen sie die Prüfung nicht mehr).
begin;

do $$
begin
  if to_regprocedure('public.page_check_base(jsonb, uuid, boolean)') is null then
    alter function public.page_check(jsonb, uuid, boolean) rename to page_check_base;
  end if;
end;
$$;
revoke execute on function public.page_check_base(jsonb, uuid, boolean) from public, anon, authenticated;

create or replace function public.page_check(p_page jsonb, p_uid uuid, p_template boolean default false)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_card jsonb;
  v_key text;
  v_val jsonb;
  v_max int;
  v_de jsonb := '[]'::jsonb;
  v_en jsonb := '[]'::jsonb;
  v_sec jsonb;
  v_tr jsonb;
  v_plain jsonb;
  v_txt text;
  v_reason text;
begin
  -- Ohne englische Fassung (oder keine Baukasten-Seite): wie bisher
  if jsonb_typeof(p_page) <> 'object'
     or coalesce(case when jsonb_typeof(p_page->'v') = 'number' then (p_page->'v')::numeric end <> 2, true)
     or jsonb_typeof(p_page->'sections') is distinct from 'array'
     or not (p_page ? 'en' or exists (select 1 from jsonb_array_elements(p_page->'sections') s
                                       where jsonb_typeof(s) = 'object' and s ? 'en')) then
    perform public.page_check_base(p_page, p_uid, p_template);
    return;
  end if;
  if p_template then raise exception 'template must be a free page' using errcode = '22023'; end if;
  -- Beide Fassungen zusammen; jede einzelne prüft page_check_base wie bisher auf 60000
  if octet_length(p_page::text) > 110000 then raise exception 'page too large' using errcode = '54000'; end if;

  -- Englische Profiltexte der Karte
  if p_page ? 'en' then
    v_card := p_page->'en';
    if jsonb_typeof(v_card) <> 'object' then raise exception 'invalid page' using errcode = '22023'; end if;
    for v_key, v_val in select * from jsonb_each(v_card) loop
      if v_key = 'links' then
        if jsonb_typeof(v_val) <> 'object'
           or (select count(*) from jsonb_object_keys(v_val)) > 100
           or exists (select 1 from jsonb_each(v_val) l
                       where l.key !~ '^[0-9a-zA-Z-]{1,40}$' or jsonb_typeof(l.value) <> 'string'
                          or char_length(l.value #>> '{}') > 60) then
          raise exception 'invalid page' using errcode = '22023';
        end if;
      else
        v_max := case v_key when 'headline' then 120 when 'pitch' then 120 when 'about' then 1500
                            when 'offer' then 600 when 'seek' then 600 end;
        if v_max is null or jsonb_typeof(v_val) <> 'string' or char_length(v_val #>> '{}') > v_max then
          raise exception 'invalid page' using errcode = '22023';
        end if;
      end if;
    end loop;
    if to_regprocedure('public.content_problem(text)') is not null then
      select string_agg(x #>> '{}', E'\n') into v_txt from jsonb_path_query(v_card, 'lax $.** ? (@.type() == "string")') x;
      execute 'select public.content_problem($1)' into v_reason using coalesce(v_txt, '');
      if v_reason is not null then raise exception 'XYNTAL_MODERATION:%', v_reason using errcode = 'P0001'; end if;
    end if;
  end if;

  -- Abschnitte: deutsche Fassung ohne en, englische mit props || en (Reihenfolge bleibt)
  for v_sec in select value from jsonb_array_elements(p_page->'sections') with ordinality order by ordinality loop
    if jsonb_typeof(v_sec) = 'object' and v_sec ? 'en' then
      v_tr := v_sec->'en';
      if jsonb_typeof(v_tr) <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
      v_plain := v_sec - 'en';
      if v_plain ? 'props' and jsonb_typeof(v_plain->'props') <> 'object' then raise exception 'invalid section' using errcode = '22023'; end if;
      -- Nur Felder, die der Abschnitt auch auf Deutsch hat (übersetzt wird, was da ist)
      if exists (select 1 from jsonb_object_keys(v_tr) k where not (coalesce(v_plain->'props', '{}'::jsonb) ? k)) then
        raise exception 'invalid section' using errcode = '22023';
      end if;
      v_de := v_de || jsonb_build_array(v_plain);
      v_en := v_en || jsonb_build_array(v_plain || jsonb_build_object('props', coalesce(v_plain->'props', '{}'::jsonb) || v_tr));
    else
      v_de := v_de || jsonb_build_array(v_sec);
      v_en := v_en || jsonb_build_array(v_sec);
    end if;
  end loop;
  perform public.page_check_base((p_page - 'en') || jsonb_build_object('sections', v_de), p_uid, false);
  perform public.page_check_base((p_page - 'en') || jsonb_build_object('sections', v_en), p_uid, false);
end;
$$;
revoke execute on function public.page_check(jsonb, uuid, boolean) from public, anon, authenticated;

commit;
