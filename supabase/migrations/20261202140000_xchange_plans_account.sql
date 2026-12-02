-- Xchange (Discord): xchange_plans liefert zusätzlich eine pseudonyme Konto-Kennung.
--
-- • Warum: Der Bot belohnt Einladungen auf den Xchange-Server. Wer mehrere
--   Discord-Accounts mit demselben Xyntal-Konto verknüpft (einen über die Website,
--   einen über die App), könnte sich selbst einladen und den Bonus mehrfach abholen.
--   An der gleichen Kennung erkennt der Bot, dass zwei Discord-Accounts zum selben
--   Konto gehören.
-- • Was die Kennung ist: SHA-256 (hex) aus Profil-Kennung, ':' und dem key_hash des
--   Bot-Schlüssels, mit dem gefragt wird. Für denselben Schlüssel bleibt sie je Konto
--   gleich.
-- • Was sie nicht ist: nicht die user_id und nicht auf das Profil zurückzuführen. Der
--   Bot kann mit ihr nichts in Xyntal nachschlagen, und zwei verschiedene
--   Bot-Schlüssel bekommen für dasselbe Konto verschiedene Kennungen (nicht über
--   Schlüssel hinweg verknüpfbar). Wird ein Schlüssel getauscht, ändern sich alle
--   Kennungen; der Bot darf sie also nur untereinander vergleichen.
-- • Sonst unverändert (Migration 20261122120000): Schlüsselprüfung, höchstens 500
--   Kennungen je Abfrage, je Discord-Kennung höchstens eine Zeile, die Verknüpfung der
--   Website gilt vor der der App. Dann zeigt auch die Konto-Kennung auf das Konto der
--   Website-Verknüpfung.
-- • Der Rückgabetyp ändert sich, deshalb wird die Funktion gelöscht und neu angelegt
--   (in einer Transaktion, die Abfrage fehlt also zu keinem Zeitpunkt). Ein Bot, der
--   nur discord_id und plan liest, läuft unverändert weiter.
begin;

drop function if exists public.xchange_plans(text, text[]);

create function public.xchange_plans(p_key text, p_discord_ids text[])
returns table (discord_id text, plan text, account text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_key_hash text;
begin
  if p_key is not null and length(p_key) >= 32 then
    select k.key_hash into v_key_hash
      from public.xchange_bot_keys k
     where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  end if;
  if v_key_hash is null then
    raise exception 'Kein Zugriff.' using errcode = '42501';
  end if;
  if coalesce(array_length(p_discord_ids, 1), 0) > 500 then
    raise exception 'Höchstens 500 Kennungen je Abfrage.' using errcode = '22023';
  end if;
  return query
    select distinct on (x.did) x.did, x.pl,
           encode(sha256(convert_to(x.pid::text || ':' || v_key_hash, 'UTF8')), 'hex')
      from (
        select i.provider_id::text as did, p.plan as pl, p.id as pid, 0 as rank
          from auth.identities i
          join public.profiles p on p.id = i.user_id
         where i.provider = 'discord'
           and i.provider_id::text = any (p_discord_ids)
        union all
        select l.discord_id, p.plan, p.id, 1
          from public.xchange_app_links l
          join public.profiles p on p.id = l.profile_id
         where l.discord_id = any (p_discord_ids)
      ) x
     order by x.did, x.rank;
end;
$$;
revoke execute on function public.xchange_plans(text, text[]) from public;
grant execute on function public.xchange_plans(text, text[]) to anon, authenticated;

commit;
