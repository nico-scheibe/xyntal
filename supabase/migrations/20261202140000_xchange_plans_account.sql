-- Xchange (Discord): xchange_plans liefert zusätzlich eine pseudonyme Konto-Kennung.
--
-- • Warum: Der Bot belohnt Einladungen auf den Xchange-Server. Wer mehrere
--   Discord-Accounts mit demselben Xyntal-Konto verknüpft (einen über die Website,
--   einen über die App), könnte sich selbst einladen und den Bonus mehrfach abholen.
--   An der gleichen Kennung erkennt der Bot, dass zwei Discord-Accounts zum selben
--   Konto gehören.
-- • Was die Kennung ist: HMAC-SHA-256 (hex) über die Profil-Kennung, mit einem
--   zufälligen Salz (32 Byte) als Schlüssel. Das Salz liegt je Bot-Schlüssel in
--   xchange_bot_keys.account_salt und verlässt die Datenbank nie. Für denselben
--   Bot-Schlüssel bleibt die Kennung je Konto gleich.
-- • Was sie nicht ist: nicht die user_id und ohne das Salz nicht auf das Profil
--   zurückzuführen – auch nicht für jemanden, der den Bot-Schlüssel kennt und alle
--   (öffentlich lesbaren) Profil-Kennungen durchprobiert. Zwei Bot-Schlüssel haben
--   verschiedene Salze, ihre Kennungen lassen sich also nicht miteinander verknüpfen.
--   Wer dagegen die Datenbank selbst lesen kann (Eigentümer, SQL-Editor), kennt das
--   Salz und kann die Kennungen zuordnen; davor schützt sie nicht.
-- • Das Salz darf nie neu erzeugt werden: Mit einem neuen Salz (auch mit einem neuen
--   Bot-Schlüssel, also einer neuen Zeile) ändern sich alle Kennungen. Der Bot darf
--   sie nur untereinander vergleichen. „add column if not exists“ lässt ein
--   bestehendes Salz bei einem zweiten Lauf der Datei unangetastet.
-- • Keine Kennung (account = null) bekommt ein Konto, das gesperrt (ban_active) oder
--   nicht freigegeben ist (status <> 'approved', also 'pending' oder 'rejected' –
--   dieselbe Bedeutung wie is_approved_member). Ein solches Konto zählt für den
--   Einladungs-Bonus nicht. discord_id und plan kommen trotzdem wie bisher, an Rollen
--   und Lounge ändert sich also nichts.
-- • Sonst unverändert (Migration 20261122120000): Schlüsselprüfung, höchstens 500
--   Kennungen je Abfrage, je Discord-Kennung höchstens eine Zeile, die Verknüpfung der
--   Website gilt vor der der App. Dann gehört auch die Konto-Kennung zum Konto der
--   Website-Verknüpfung.
-- • Der Rückgabetyp ändert sich, deshalb wird die Funktion gelöscht und neu angelegt
--   (in einer Transaktion, die Abfrage fehlt also zu keinem Zeitpunkt). Ein Bot, der
--   nur discord_id und plan liest, läuft unverändert weiter.
-- • Setzt pgcrypto im Schema extensions voraus (extensions.gen_random_bytes,
--   extensions.hmac), wie schon 20261118180000_altersgrenze_sperrliste.sql.
begin;

-- Der Default ist volatil: PostgreSQL schreibt die Tabelle neu und wertet ihn für jede
-- bestehende Zeile einzeln aus – jeder Bot-Schlüssel bekommt ein eigenes Salz.
alter table public.xchange_bot_keys
  add column if not exists account_salt bytea not null default extensions.gen_random_bytes(32);
-- Wie bisher: Niemand außer dem Eigentümer liest die Tabelle, also auch das Salz nicht.
revoke all on public.xchange_bot_keys from public, anon, authenticated;

drop function if exists public.xchange_plans(text, text[]);

create function public.xchange_plans(p_key text, p_discord_ids text[])
returns table (discord_id text, plan text, account text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_salt bytea;
begin
  if p_key is not null and length(p_key) >= 32 then
    select k.account_salt into v_salt
      from public.xchange_bot_keys k
     where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  end if;
  if v_salt is null then
    raise exception 'Kein Zugriff.' using errcode = '42501';
  end if;
  if coalesce(array_length(p_discord_ids, 1), 0) > 500 then
    raise exception 'Höchstens 500 Kennungen je Abfrage.' using errcode = '22023';
  end if;
  return query
    select distinct on (x.did) x.did, x.pl,
           case when x.ok
                then encode(extensions.hmac(convert_to(x.pid::text, 'UTF8'), v_salt, 'sha256'), 'hex')
           end
      from (
        select i.provider_id::text as did, p.plan as pl, p.id as pid,
               (p.status = 'approved' and not public.ban_active(p.banned, p.banned_until)) as ok,
               0 as rank
          from auth.identities i
          join public.profiles p on p.id = i.user_id
         where i.provider = 'discord'
           and i.provider_id::text = any (p_discord_ids)
        union all
        select l.discord_id, p.plan, p.id,
               (p.status = 'approved' and not public.ban_active(p.banned, p.banned_until)),
               1
          from public.xchange_app_links l
          join public.profiles p on p.id = l.profile_id
         where l.discord_id = any (p_discord_ids)
      ) x
     order by x.did, x.rank;
end;
$$;
revoke execute on function public.xchange_plans(text, text[]) from public;
grant execute on function public.xchange_plans(text, text[]) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
