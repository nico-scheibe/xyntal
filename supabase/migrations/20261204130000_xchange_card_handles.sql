-- Xchange (Discord): Der Guard-Bot setzt den öffentlichen Xyntal-Username (Wunsch-Link der Karte,
-- xyntal.com/<handle>) als Nickname verknüpfter Mitglieder. Dafür fragt er hier nach dem Handle.
--
-- • xchange_card_handles(schlüssel, kennungen): Discord-Kennung → handle, für bis zu 500 Kennungen je
--   Aufruf. Kennungen ohne passende Karte fehlen in der Antwort.
-- • Zuordnung wie xchange_plans (20261202140000_xchange_plans_account.sql): Discord-Kennung → Konto über
--   auth.identities (provider = 'discord', Verknüpfung auf der Website) oder public.xchange_app_links
--   (Verknüpfung in der Desktop-App). Hat eine Kennung beide, gilt die Website. Erst wird das Konto
--   bestimmt, dann dessen Karte geprüft: Es kommt nie ersatzweise der Handle eines anderen Kontos.
-- • Ein Handle kommt nur, wenn die Karte öffentlich unter ihrem Link steht: is_public, handle gesetzt,
--   Profil nicht abgelehnt, Konto nicht gesperrt, Altersgrenze erfüllt (age_ok, wie get_member_cards in
--   20261127170000_ohne_freischaltung_alle_karten.sql). Ausgeblendet, abgelehnt oder gesperrt: kein
--   Handle, der Bot nimmt dann seinen Nickname zurück.
-- • Nie Name, E-Mail, Tarif oder user_id. Der Handle ist ohnehin öffentlich (Link der Karte).
-- • Zugriff: derselbe Bot-Schlüssel wie bei xchange_plans (public.xchange_bot_keys). Falscher oder
--   fehlender Schlüssel: Fehler 42501.
-- Nach 20261202140000_xchange_plans_account.sql; darf mehrfach laufen.
begin;

create or replace function public.xchange_card_handles(p_key text, p_discord_ids text[])
returns table (discord_id text, handle text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_key is null or length(p_key) < 32 or not exists (
    select 1 from public.xchange_bot_keys k
     where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  ) then
    raise exception 'Kein Zugriff.' using errcode = '42501';
  end if;
  if coalesce(array_length(p_discord_ids, 1), 0) > 500 then
    raise exception 'Höchstens 500 Kennungen je Abfrage.' using errcode = '22023';
  end if;
  return query
    select a.did, c.handle
      from (
        -- Je Kennung genau ein Konto: Website (rank 0) vor App (rank 1), bei Gleichstand fest nach Konto.
        select distinct on (x.did) x.did, x.uid
          from (
            select i.provider_id::text as did, i.user_id as uid, 0 as rank
              from auth.identities i
             where i.provider = 'discord'
               and i.provider_id::text = any (p_discord_ids)
            union all
            select l.discord_id, l.profile_id, 1
              from public.xchange_app_links l
             where l.discord_id = any (p_discord_ids)
          ) x
         order by x.did, x.rank, x.uid
      ) a
      join public.profiles p on p.id = a.uid
      join public.waitlist_cards c on c.user_id = a.uid
     where c.is_public
       and c.handle is not null
       and p.status <> 'rejected'
       and not public.ban_active(p.banned, p.banned_until)
       and public.age_ok(a.uid);
end;
$$;
revoke execute on function public.xchange_card_handles(text, text[]) from public;
grant execute on function public.xchange_card_handles(text, text[]) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
