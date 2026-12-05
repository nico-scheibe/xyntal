-- Eigene Angaben auf der Xyntal-Karte: freie Text-Felder, Socials, eigene Bezeichnung und eigener „Ich suche“-Text.
-- Nach 20261213120000_admin_profilseite.sql ausführen; darf mehrfach laufen.
--
-- • Neue Spalte waitlist_cards.extras (jsonb, höchstens 12000 Bytes), getrennt von design:
--   design ist auf 1000 Bytes begrenzt und wird von der Desktop-App beim Speichern neu geschrieben –
--   eigene Angaben gingen dort verloren. Aufbau (alles optional, leere Werte fallen weg):
--     { "fields":  [{"id": "f_ab12cd", "label": "Sprachen", "text": "Deutsch, Englisch"}],   -- bis 6, Titel ≤ 30, Text ≤ 160
--       "socials": ["https://instagram.com/name", "https://github.com/name"],               -- bis 8, nur http(s), ≤ 200
--       "role_text": "Indie Hacker",                                                       -- ≤ 40, ersetzt den Bereich auf der Karte
--       "looking_text": "eine:n iOS-Entwickler:in für meine Musik-App" }                   -- ≤ 60, ersetzt „Sucht …“ auf der Karte
--   role und looking bleiben die festen Kategorien (Matching, Admin-Filter, Desktop-App).
-- • Reihenfolge und Ausblenden laufen weiter über design.order/design.off; neu erlaubt sind dort die Schlüssel
--   "socials" und die Feld-IDs (f_…). Die Website prüft sie gegen extras (xcard.js, card-builder.js, card-story.js).
-- • Schreiben nur über save_my_card_extras (security definer, 2FA wie get_my_card). Direkte Spaltenrechte gibt es
--   nicht (authenticated darf auf waitlist_cards nur note, is_public, handle ändern). Gesperrte Konten blockt der
--   bestehende Trigger waitlist_cards_banned_guard.
-- • Lesen:
--   eigenes Konto  POST /rest/v1/rpc/get_my_card_extras      {}                   → extras ({} ohne Angaben)
--   eine Karte     POST /rest/v1/rpc/get_card_extras         {"p_handle": "<h>"}  → extras oder null
--                  sichtbar genau dann, wenn get_public_card die Karte zeigt
--   Mitglieder     POST /rest/v1/rpc/get_member_cards_extras {}                   → {"<user_id>": extras, …}
--                  dieselbe Auswahl wie get_member_cards
--   Socials sind Kontaktdaten: Für Besucher ohne Login fallen sie bei Mitgliedern unter 18 weg
--   (card_contact_hidden, wie Stadt und Link in 20261204120000_karten_kontakt_unter_18.sql).
begin;

alter table public.waitlist_cards add column if not exists extras jsonb;
alter table public.waitlist_cards drop constraint if exists waitlist_cards_extras_check;
alter table public.waitlist_cards add constraint waitlist_cards_extras_check
  check (extras is null or (jsonb_typeof(extras) = 'object' and octet_length(extras::text) <= 12000));

create schema if not exists private;

-- Einzeiliger Text: Leerraum zusammenfassen, kürzen
create or replace function private.card_extras_line(p text, p_max int)
returns text language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(p, ''), '[[:space:]]+', ' ', 'g')), p_max);
$$;

-- Eingabe absichern: nur bekannte Schlüssel, Grenzen wie oben; leeres Ergebnis = '{}'
create or replace function private.card_extras_clean(p_extras jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with src as (
    select case when jsonb_typeof(p_extras) = 'object' then p_extras else '{}'::jsonb end as e
  ),
  f_raw as (
    select x.n, x.v ->> 'id' as id,
           private.card_extras_line(x.v ->> 'label', 30) as label,
           private.card_extras_line(x.v ->> 'text', 160) as text
    from src
    cross join lateral jsonb_array_elements(case when jsonb_typeof(src.e -> 'fields') = 'array' then src.e -> 'fields' else '[]'::jsonb end)
      with ordinality as x(v, n)
    where jsonb_typeof(x.v) = 'object' and (x.v ->> 'id') ~ '^f_[0-9a-z]{4,8}$'
  ),
  f_ok as (
    select distinct on (id) n, id, label, text from f_raw where text <> '' order by id, n
  ),
  f as (
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label, 'text', text) order by n), '[]'::jsonb) as v
    from (select * from f_ok order by n limit 6) t
  ),
  s_raw as (
    select x.n, left(btrim(x.v #>> '{}'), 200) as url
    from src
    cross join lateral jsonb_array_elements(case when jsonb_typeof(src.e -> 'socials') = 'array' then src.e -> 'socials' else '[]'::jsonb end)
      with ordinality as x(v, n)
    where jsonb_typeof(x.v) = 'string'
  ),
  s_ok as (
    select distinct on (url) n, url from s_raw
    where url ~* '^https?://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'
    order by url, n
  ),
  s as (
    select coalesce(jsonb_agg(url order by n), '[]'::jsonb) as v
    from (select * from s_ok order by n limit 8) t
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'fields', nullif(f.v, '[]'::jsonb),
    'socials', nullif(s.v, '[]'::jsonb),
    'role_text', nullif(private.card_extras_line(src.e ->> 'role_text', 40), ''),
    'looking_text', nullif(private.card_extras_line(src.e ->> 'looking_text', 60), '')))
  from src, f, s;
$$;

-- Ansicht für andere: Socials nur, wenn die Kontaktdaten der Karte sichtbar sind
create or replace function private.card_extras_view(p_extras jsonb, p_hidden boolean)
returns jsonb language sql immutable set search_path = '' as $$
  select case
    when p_extras is null or jsonb_typeof(p_extras) <> 'object' then null
    when coalesce(p_hidden, false) then nullif(p_extras - 'socials', '{}'::jsonb)
    else nullif(p_extras, '{}'::jsonb)
  end;
$$;
revoke all on function private.card_extras_line(text, int) from public, anon, authenticated;
revoke all on function private.card_extras_clean(jsonb) from public, anon, authenticated;
revoke all on function private.card_extras_view(jsonb, boolean) from public, anon, authenticated;

-- Eigene Angaben speichern; Rückgabe: der gespeicherte (bereinigte) Stand
create or replace function public.save_my_card_extras(p_extras jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  bigint;
  v_x   jsonb;
begin
  if v_uid is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'Bitte bestätige zuerst deinen 2FA-Code.' using errcode = '42501'; end if;
  if octet_length(coalesce(p_extras, '{}'::jsonb)::text) > 40000 then
    raise exception 'Zu viele Angaben auf einmal.' using errcode = '54000';
  end if;
  select id into v_id from public.waitlist_cards where user_id = v_uid;
  if v_id is null then raise exception 'Speichere zuerst deine Karte.' using errcode = 'P0002'; end if;
  v_x := private.card_extras_clean(p_extras);
  if v_x = '{}'::jsonb then v_x := null; end if;
  if v_x is not null and octet_length(v_x::text) > 12000 then
    raise exception 'Deine eigenen Angaben sind zu lang.' using errcode = '54000';
  end if;
  update public.waitlist_cards set extras = v_x, updated_at = now() where id = v_id and extras is distinct from v_x;
  return coalesce(v_x, '{}'::jsonb);
end;
$$;
revoke execute on function public.save_my_card_extras(jsonb) from public, anon;
grant execute on function public.save_my_card_extras(jsonb) to authenticated;

create or replace function public.get_my_card_extras()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if not public.mfa_ok() then raise exception 'Bitte bestätige zuerst deinen 2FA-Code.' using errcode = '42501'; end if;
  return coalesce((select extras from public.waitlist_cards where user_id = auth.uid()), '{}'::jsonb);
end;
$$;
revoke execute on function public.get_my_card_extras() from public, anon;
grant execute on function public.get_my_card_extras() to authenticated;

-- Eine Karte: dieselbe Sichtbarkeit wie get_public_card (öffentlich, nicht gesperrt, Altersregeln)
create or replace function public.get_card_extras(p_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.card_extras_view(c.extras, public.card_contact_hidden(c.user_id))
  from public.waitlist_cards c
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$'
    and c.handle = lower(trim(p_handle))
    and c.extras is not null
    and coalesce(public.get_public_card(c.handle) ? 'name', false);
$$;
revoke execute on function public.get_card_extras(text) from public;
grant execute on function public.get_card_extras(text) to anon, authenticated;

-- Mitgliederliste: dieselbe Auswahl wie get_member_cards (20261209130000_creator_abzeichen.sql)
create or replace function public.get_member_cards_extras()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.user_id::text, v.x), '{}'::jsonb)
  from public.waitlist_cards c
  join public.profiles p on p.id = c.user_id
  cross join lateral (select private.card_extras_view(c.extras, public.card_contact_hidden(c.user_id)) as x) v
  where c.extras is not null and v.x is not null
    and p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(c.user_id);
$$;
revoke execute on function public.get_member_cards_extras() from public;
grant execute on function public.get_member_cards_extras() to anon, authenticated;

notify pgrst, 'reload schema';
commit;
