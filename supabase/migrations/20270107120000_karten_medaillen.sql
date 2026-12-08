-- Abzeichen ab Gold (Stufe 3) auf der Xyntal-Karte (nico 08.12.2026: „ab Stufe 3 sollen sie auf der Xyntal-Karte angezeigt werden“).
--
-- Die Stufen stehen in member_badges (20261217120000_abzeichen_bestenlisten.sql, vom App-Server geschrieben,
-- von Xyntal vergebene Stufen sind schon eingerechnet). Die Tabelle bleibt für anon/authenticated gesperrt;
-- gelesen wird nur über diese Funktionen, und nur Abzeichen und Stufe (keine Messwerte).
--
--   Öffentliche Karte  POST /rest/v1/rpc/get_card_badges {"p_handle": "…"}   → [{"badge": "fels", "tier": 5}, …]
--   Eigene Karte       POST /rest/v1/rpc/get_my_card_badges {}               → dasselbe für das angemeldete Konto
--   Mitglieder         POST /rest/v1/rpc/get_member_cards_badges {}          → {"<user_id>": [...], …}
--
-- Reihenfolge: höchste Stufe zuerst, dann nach Schlüssel. Ohne Abzeichen ab Gold: [] bzw. kein Eintrag.
-- Darf mehrfach laufen.
begin;

create schema if not exists private;

create or replace function private.card_medals(p_uid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('badge', b.badge, 'tier', b.tier) order by b.tier desc, b.badge), '[]'::jsonb)
    from public.member_badges b
   where b.user_id = p_uid and b.tier >= 3;
$$;
revoke all on function private.card_medals(uuid) from public;

create or replace function public.get_card_badges(p_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.card_medals(c.user_id)
    from public.waitlist_cards c
   where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$'
     and c.handle = lower(trim(p_handle))
     and coalesce(public.get_public_card(c.handle) ? 'name', false);
$$;
revoke execute on function public.get_card_badges(text) from public;
grant execute on function public.get_card_badges(text) to anon, authenticated;

create or replace function public.get_my_card_badges()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then '[]'::jsonb else private.card_medals(auth.uid()) end;
$$;
revoke execute on function public.get_my_card_badges() from public;
grant execute on function public.get_my_card_badges() to authenticated;

-- Mitgliederliste: dieselbe Auswahl wie get_member_cards_extras (20261214120000_karten_eigene_angaben.sql)
create or replace function public.get_member_cards_badges()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.user_id::text, x.medals), '{}'::jsonb)
    from (
      select b.user_id, jsonb_agg(jsonb_build_object('badge', b.badge, 'tier', b.tier) order by b.tier desc, b.badge) as medals
        from public.member_badges b
        join public.waitlist_cards c on c.user_id = b.user_id
        join public.profiles p on p.id = b.user_id
       where b.tier >= 3
         and p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(b.user_id)
       group by b.user_id
    ) x;
$$;
revoke execute on function public.get_member_cards_badges() from public;
grant execute on function public.get_member_cards_badges() to anon, authenticated;

notify pgrst, 'reload schema';
commit;
