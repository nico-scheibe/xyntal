-- Ohne Freischaltung: Konto anlegen + Geburtsdatum (ab 16) = Xyntal voll nutzen, begrenzt nur durch Tarif und
-- Spam-Grenzen. Einen Zustand „wartet auf Freigabe“ gibt es nicht mehr.
--
-- EIN BEGRIFF, „AKTIVES MITGLIED“: Ein Konto ist aktiv, wenn es
--   - nicht abgelehnt ist (status <> 'rejected'),
--   - nicht gesperrt ist (ban_active),
--   - bestätigt ist: E-Mail oder Telefon bestätigt, oder Anmeldung über Apple/Google/Discord/LinkedIn
--     (wie profile_review_problem() in 20261127170000_ohne_freischaltung_alle_karten.sql; verborgene
--     Apple-Adressen bekommen keine Bestätigungsmail),
--   - die Altersgrenze erfüllt (age_ok: Geburtsdatum ab 16, oder Bestandskonto ohne Datum).
--   Die Regel steht genau einmal in private.member_active(uuid). is_active_member() fragt sie für das eigene Konto,
--   is_approved_member() bedeutet ab jetzt dasselbe wie is_active_member(). Damit ziehen alle Regeln, die
--   is_approved_member() nutzen (Beiträge, Kommentare, Likes, Reaktionen, Börse, Projekte, Treffen lesen,
--   event_counts …), ohne eigene Änderung mit.
--
-- WAS 'pending' BISHER NOCH TAT: Ein als unter 16 erkanntes Konto steht auf 'pending' (set_my_birthdate,
--   admin_set_birthdate). Mehrere Regeln haben deshalb beim ZIEL-Konto status = 'approved' verlangt, um die
--   Altersgrenze auch dort durchzusetzen (Profile lesen, Nachrichten an, Kommentar-Hinweis). Diese Stellen
--   fragen jetzt direkt member_active(ziel): Unter 16, gesperrt und abgelehnt bleiben genauso ausgesperrt,
--   ein Konto, dessen 16. Geburtstag schon war, ist es nicht mehr, auch wenn sein Profil noch auf 'pending'
--   steht. Der Status bleibt als Feld für 'rejected' und die Admin-Anzeige erhalten; set_my_birthdate() und
--   admin_set_birthdate() dürfen weiter auf 'pending' zurückstufen, keine Regel hängt mehr daran.
--
-- ERSETZT (jeweils die neueste Fassung, Bedingungen sonst wortgleich):
--   private.member_active(uuid)    neu, security definer, im Schema private. Das Schema liefert PostgREST nicht
--                                  aus (hosting/hetzner/supabase: PGRST_DB_SCHEMAS bleibt beim Supabase-Standard
--                                  public, storage, graphql_public), die Funktion ist also kein RPC. anon und
--                                  authenticated haben nur USAGE auf dem Schema und EXECUTE auf die zwei Funktionen,
--                                  weil Policies mit den Rechten des Fragenden laufen. age_ok(uuid) bleibt gesperrt.
--   card_contact_hidden(uuid)      20261204120000: maskierte Stadt, Karten-Link und Social-Links von Konten unter 18
--                                  nur für Gäste. Jetzt für jeden Betrachter, der kein aktives Mitglied ist (Gast
--                                  oder angemeldet ohne Geburtsdatum, unter 16 …). get_member_cards() und
--                                  get_public_card() rufen sie auf.
--   get_member_cards(), get_public_card()  20261204120000: maskierte city und link als '' statt null (die Spalten
--                                  sind not null default ''; null hieß also „unter 18“). Sonst wortgleich.
--   is_active_member()             20261113140000: + Anmeldung über Apple/Google … zählt als bestätigt.
--   is_approved_member()           20261118120000: status = 'approved' … → is_active_member(). EXECUTE nicht mehr
--                                  für PUBLIC, nur noch für anon und authenticated (die Leseregeln für Beiträge,
--                                  Treffen usw. laufen auch für Gäste und brauchen es).
--   "Profile lesen"                20261127150000: status = 'approved' and not ban_active → member_active(id).
--                                  Dazu: Ein ANGEMELDETES Konto, das selbst kein aktives Mitglied ist, sieht keine
--                                  fremden Profile (eigene Zeile bleibt). Sonst sähe es die Kontaktspalten (about,
--                                  offer, seek, linkedin, instagram, website …; Spaltenrecht aus
--                                  20261203120000_profiles_spalten_authenticated.sql) – und eine Regel nur für
--                                  Profile unter 18 verriete im Vergleich mit der Gast-Ansicht, wer 16 oder 17 ist.
--                                  Gäste unverändert (sie lesen nur sieben Spalten, 20261202120000).
--   "Profile lesen (angemeldet)"   20261118120000: not ban_active and status = 'approved' → member_active(id).
--   "Nachrichten senden"           20261118140000: Empfänger status = 'approved' → member_active(recipient_id).
--   "Eigene Hinweise lesen" und
--   "Eigene Hinweise gelesen setzen" 004_notifications: ohne is_approved_member(). Eigene Benachrichtigungen
--                                  liest jedes angemeldete Konto (nur die eigenen, recipient_id = auth.uid()).
--   notify_post_comment()          004_notifications: Empfänger status = 'approved' → member_active(author_id).
--   set_event_attendance()         006_events: is_active_member(), Meldung ohne „Freigabe“.
--   xchange_plans()                20261202140000: Konto-Kennung für status = 'approved' and not ban_active →
--                                  member_active(id). Nur, wenn die Spalte account_salt da ist (Migration
--                                  20261202140000 eingespielt); sonst gibt es keine Konto-Kennung.
--   avatar_item_unlocked_by()      20261115120000: Stufe 1 und 2 status = 'approved' → status <> 'rejected'.
--                                  Nur, wenn 20261115120000 eingespielt ist (live bisher nicht).
--   my_profile_review()            20261127170000: problem 'underage' statt 'birthdate', wenn ein Geburtsdatum
--                                  eingetragen ist und unter 16 liegt. 'birthdate' heißt jetzt nur noch: fehlt.
--                                  Die Website zeigt damit überall „Geburtsdatum eintragen“ bzw. „ab 16“.
--
-- ABGESCHALTET: Die Benachrichtigung „Du bist freigeschaltet“ (Trigger notification_after_approval,
--   20261028190000 / 20261105110000). notify_profile_approved() tut nichts mehr, falls eine ältere Datei den
--   Trigger wieder anlegt. Vorhandene Hinweise dieser Art bleiben in der Tabelle, die Website zeigt sie nicht.
--
-- UNVERÄNDERT: Die Automatik (auto_approve_profile, approve_on_confirm) setzt neue Konten weiter auf
--   'approved', sobald bestätigt + nicht gesperrt + age_ok. purge_unconfirmed_accounts() (20261127120000)
--   löscht weiter nur Konten, deren E-Mail UND Telefon unbestätigt sind, die sich nie angemeldet haben und
--   keine Apple/Google/Discord/LinkedIn-Anmeldung haben; bestätigte Konten ohne Geburtsdatum fallen nicht
--   darunter. Die zusätzliche Bedingung status = 'pending' dort lässt nur von Admins angefasste Konten aus.
--   Sperre, Ablehnung, Altersgrenze 16, alle Tarif- und Spam-Grenzen.
--
-- BESTAND: Wartende Profile, die profile_review_problem() bestehen, werden einmal auf 'approved' gesetzt
--   (ohne Benachrichtigung, der Trigger ist vorher weg).
--
-- Nach 20261207120000_app_gemeinsame_2fa.sql und den Migrationen vom 27.11. (has_public_card,
-- profile_review_problem mit Apple/Google). Läuft als Transaktion, darf mehrfach laufen.
-- Test: tests/ohne_freischaltung.sql.
-- Rückgängig: die oben genannten Fassungen erneut einspielen (in der Reihenfolge ihrer Dateinamen).
begin;

-- ---------- 1) Sicherheitsnetz ----------
do $$ begin
  if to_regprocedure('public.age_ok(uuid)') is null
     or to_regprocedure('public.ban_active(boolean, timestamp with time zone)') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.beta_application_required()') is null
     or to_regprocedure('public.has_public_card(uuid)') is null
     or to_regprocedure('public.profile_review_problem(public.profiles)') is null
     or to_regprocedure('public.approve_on_confirm()') is null
     or to_regclass('auth.identities') is null
     or to_regclass('public.messages') is null
     or to_regclass('public.notifications') is null
     or to_regclass('public.posts') is null
     or to_regprocedure('public.card_contact_hidden(uuid)') is null then
    raise exception 'Voraussetzungen fehlen: erst die Migrationen bis 20261207120000 (u. a. 20261127170000_ohne_freischaltung_alle_karten.sql und 20261204120000_karten_kontakt_unter_18.sql) einspielen, dann diese Datei.';
  end if;
end $$;

-- ---------- 2) Die eine Regel: aktives Mitglied (Schema private, kein RPC) ----------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create or replace function private.member_active(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_id is not null and exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
     where p.id = p_id
       and p.status <> 'rejected'
       and not public.ban_active(p.banned, p.banned_until)
       and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null
            or exists (select 1 from auth.identities i
                        where i.user_id = p.id and i.provider not in ('email', 'phone')))
       and public.age_ok(p.id)
  );
$$;
revoke execute on function private.member_active(uuid) from public;
grant execute on function private.member_active(uuid) to anon, authenticated;

-- Frühere Fassung dieser Datei (Regel nur für Profile unter 18) entfernen; ersetzt durch Block 3.
drop policy if exists "Profile lesen" on public.profiles;
drop function if exists private.minor_hidden(uuid);

-- Grundlage: 20261113140000_age_gate_publishing.sql. Neu: die Regel aus member_active(), damit auch
--   Apple/Google ohne email_confirmed_at zählt. not beta_application_required() bleibt (liefert heute false).
create or replace function public.is_active_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.member_active(auth.uid()) and not public.beta_application_required();
$$;
revoke execute on function public.is_active_member() from public;
grant execute on function public.is_active_member() to anon, authenticated;

-- Grundlage: 20261118120000_altersgrenze_schliessen.sql. Bedeutet ab jetzt dasselbe wie is_active_member().
--   Rechte bleiben, wie sie sind (create or replace).
create or replace function public.is_approved_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active_member();
$$;
revoke execute on function public.is_approved_member() from public;
grant execute on function public.is_approved_member() to anon, authenticated;

-- ---------- 3) Profile lesen ----------
-- Grundlage: "Profile lesen" aus 20261127150000_profile_public_with_card.sql. Neu: member_active() im zweiten Zweig,
--   und fremde Profile nur für Gäste oder aktive Mitglieder (je Abfrage einmal ausgewertet, (select …)).
drop policy if exists "Profile lesen" on public.profiles;
create policy "Profile lesen" on public.profiles
  for select to anon, authenticated
  using (
    id = (select auth.uid())
    or (((select auth.uid()) is null or (select public.is_active_member()))
        and ((private.member_active(id) and (is_public or (select public.is_active_member())))
             or (not public.ban_active(banned, banned_until) and status <> 'rejected' and public.has_public_card(id))))
    or (select public.is_admin())
  );

-- Grundlage: "Profile lesen (angemeldet)" aus 20261118120000_altersgrenze_schliessen.sql.
drop policy if exists "Profile lesen (angemeldet)" on public.profiles;
create policy "Profile lesen (angemeldet)" on public.profiles
  for select to authenticated
  using (private.member_active(id) and (select public.is_active_member()));

-- Grundlage: card_contact_hidden() aus 20261204120000_karten_kontakt_unter_18.sql. Neu: not is_active_member()
--   statt auth.uid() is null. Für Gäste ist is_active_member() false, für sie ändert sich nichts.
create or replace function public.card_contact_hidden(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.member_birthdates b
                  where b.id = p_id and b.birthdate > (current_date - interval '18 years')::date)
     and not public.is_active_member();
$$;
revoke execute on function public.card_contact_hidden(uuid) from public, anon, authenticated;

-- Grundlage: get_member_cards() und get_public_card() aus 20261204120000_karten_kontakt_unter_18.sql. Neu allein:
--   maskierte city und link als '' statt null – nicht unterscheidbar von einer Karte ohne Stadt oder Link.
create or replace function public.get_member_cards()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', c.user_id, 'handle', c.handle, 'name', c.name, 'role', c.role, 'level', c.level,
      'skills', to_jsonb(c.skills), 'hours', c.hours, 'mode', c.mode,
      'city', case when h.hidden then '' else c.city end,
      'looking', c.looking, 'pitch', c.pitch,
      'link', case when h.hidden then '' else c.link end,
      'design', coalesce(c.design, '{}'::jsonb),
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'avatar_path', case when p.avatar_path ~ '\.jpg$' or p.is_premium then nullif(p.avatar_path, '') end
    ) order by c.created_at desc), '[]'::jsonb)
  from public.waitlist_cards c
  join public.profiles p on p.id = c.user_id
  cross join lateral (select public.card_contact_hidden(c.user_id) as hidden) h
  where p.status <> 'rejected' and not public.ban_active(p.banned, p.banned_until) and public.age_ok(c.user_id);
$$;
revoke execute on function public.get_member_cards() from public;
grant execute on function public.get_member_cards() to anon, authenticated;

create or replace function public.get_public_card(p_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when c.id is null then null
    when not c.is_public or public.ban_active(p.banned, p.banned_until) then jsonb_build_object('handle', c.handle, 'reserved', true)
    else jsonb_build_object(
      'handle', c.handle, 'name', c.name, 'role', c.role, 'level', c.level, 'skills', to_jsonb(c.skills),
      'hours', c.hours, 'mode', c.mode,
      'city', case when h.hidden then '' else c.city end,
      'looking', c.looking, 'pitch', c.pitch,
      'link', case when h.hidden then '' else c.link end,
      'lang', c.lang, 'design', coalesce(c.design, '{}'::jsonb),
      'page', c.page,
      'views', c.page_views,
      'user_id', case when auth.uid() is not null then c.user_id end,
      'is_verified', coalesce(p.is_verified, false),
      'is_admin', coalesce(p.is_admin, false),
      'is_beta_tester', coalesce(p.is_beta_tester, false),
      'is_premium', coalesce(p.is_premium, false),
      'banner_path', case when p.is_premium then nullif(p.banner_path, '') end,
      'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'url', l.url, 'icon', l.icon)
                                          order by l.position, l.created_at)
                         from public.profile_links l where l.user_id = c.user_id and l.active), '[]'::jsonb),
      'profile', case when p.id is null then null else jsonb_build_object(
        'headline', p.headline, 'about', p.about, 'offer', p.offer, 'seek', p.seek,
        'linkedin', case when h.hidden then '' else p.linkedin end,
        'instagram', case when h.hidden then '' else p.instagram end,
        'website', case when h.hidden then '' else p.website end,
        'avatar_path', case when p.avatar_path ~ '\.jpg$' or p.is_premium then nullif(p.avatar_path, '') end) end)
  end
  from (select 1) one
  left join public.waitlist_cards c on c.handle = lower(trim(p_handle))
  left join public.profiles p on p.id = c.user_id
  cross join lateral (select public.card_contact_hidden(c.user_id) as hidden) h
  where lower(trim(coalesce(p_handle, ''))) ~ '^[a-z0-9][a-z0-9_-]{2,19}$';
$$;
revoke execute on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

-- ---------- 4) Nachrichten nur an aktive Mitglieder ----------
-- Grundlage: "Nachrichten senden" aus 20261118140000_altersgrenze_nachziehen.sql.
drop policy if exists "Nachrichten senden" on public.messages;
create policy "Nachrichten senden" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and recipient_id <> (select auth.uid())
    and (select public.is_active_member())
    and private.member_active(recipient_id)
  );

-- ---------- 5) Eigene Benachrichtigungen: jedes angemeldete Konto ----------
-- Grundlage: 004_notifications.sql. Neu: ohne is_approved_member(). Das Update-Recht gilt weiter nur für read_at.
drop policy if exists "Eigene Hinweise lesen" on public.notifications;
create policy "Eigene Hinweise lesen" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
drop policy if exists "Eigene Hinweise gelesen setzen" on public.notifications;
create policy "Eigene Hinweise gelesen setzen" on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- Grundlage: notify_post_comment() aus 004_notifications.sql. Neu ist allein member_active(p.author_id).
create or replace function public.notify_post_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(recipient_id, kind, sender_id, comment_id, post_id)
  select p.author_id, 'comment', new.author_id, new.id, new.post_id
  from public.posts p
  where p.id = new.post_id and p.author_id <> new.author_id and private.member_active(p.author_id);
  return new;
end;
$$;
revoke execute on function public.notify_post_comment() from public, anon, authenticated;

-- ---------- 6) Keine Benachrichtigung „Du bist freigeschaltet“ mehr ----------
drop trigger if exists notification_after_approval on public.profiles;
create or replace function public.notify_profile_approved()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  return new; -- abgeschaltet (20261208120000_ohne_freischaltung.sql)
end;
$$;
revoke execute on function public.notify_profile_approved() from public, anon, authenticated;

-- ---------- 7) Treffen: zusagen als aktives Mitglied ----------
-- Grundlage: set_event_attendance() aus 006_events.sql. Neu: is_active_member() und die Meldung.
do $outer$ begin
  if to_regclass('public.events') is not null and to_regclass('public.event_rsvps') is not null then
    execute $fn$
create or replace function public.set_event_attendance(p_event_id bigint, p_attending boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_user uuid := auth.uid();
  v_event public.events%rowtype;
begin
  if v_user is null then raise exception 'Bitte melde dich zuerst an.'; end if;
  if p_attending is null then raise exception 'Bitte wähle Zu- oder Absage.'; end if;
  if not p_attending then
    delete from public.event_rsvps where event_id=p_event_id and member_id=v_user;
    return;
  end if;
  if not public.is_active_member() then raise exception 'Zusagen kannst du mit bestätigtem Konto ab 16. In deinem Profil siehst du, was noch fehlt.'; end if;
  select * into v_event from public.events where id=p_event_id for update;
  if not found then raise exception 'Dieses Treffen ist nicht verfügbar.'; end if;
  if v_event.cancelled then raise exception 'Dieses Treffen wurde abgesagt.'; end if;
  if v_event.starts_at <= clock_timestamp() then raise exception 'Dieses Treffen hat bereits begonnen.'; end if;
  insert into public.event_rsvps(event_id,member_id) values(p_event_id,v_user)
  on conflict(event_id,member_id) do nothing;
end;
$$;
$fn$;
    execute 'revoke execute on function public.set_event_attendance(bigint, boolean) from public, anon';
    execute 'grant execute on function public.set_event_attendance(bigint, boolean) to authenticated';
  end if;
end $outer$;

-- ---------- 8) Xchange: Konto-Kennung für aktive Mitglieder ----------
-- Grundlage: xchange_plans() aus 20261202140000_xchange_plans_account.sql. Neu ist allein ok = member_active(id).
do $outer$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'xchange_bot_keys' and column_name = 'account_salt')
     and to_regclass('public.xchange_app_links') is not null then
    execute $fn$
create or replace function public.xchange_plans(p_key text, p_discord_ids text[])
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
               private.member_active(p.id) as ok,
               0 as rank
          from auth.identities i
          join public.profiles p on p.id = i.user_id
         where i.provider = 'discord'
           and i.provider_id::text = any (p_discord_ids)
        union all
        select l.discord_id, p.plan, p.id,
               private.member_active(p.id),
               1
          from public.xchange_app_links l
          join public.profiles p on p.id = l.profile_id
         where l.discord_id = any (p_discord_ids)
      ) x
     order by x.did, x.rank;
end;
$$;
$fn$;
    execute 'revoke execute on function public.xchange_plans(text, text[]) from public';
    execute 'grant execute on function public.xchange_plans(text, text[]) to anon, authenticated';
  end if;
end $outer$;

-- ---------- 9) Profil-Symbole: Basis für jedes nicht abgelehnte Konto ----------
-- Grundlage: avatar_item_unlocked_by() aus 20261115120000_avatar_items.sql. Neu: status <> 'rejected' statt
--   status = 'approved'. Wer gesperrt oder unter 16 ist, ist für andere ohnehin unsichtbar.
do $outer$ begin
  if to_regprocedure('public.avatar_items()') is not null
     and to_regprocedure('public.avatar_item_unlocked_by(text, text, text, text, text, text, text, text)') is not null then
    execute $fn$
create or replace function public.avatar_item_unlocked_by(
  p_status text, p_headline text, p_about text, p_offer text, p_seek text,
  p_linkedin text, p_website text, p_item text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.avatar_items() a
    where a.item = p_item and (
         (a.tier = 1 and p_status <> 'rejected')
      or (a.tier = 2 and p_status <> 'rejected'
          and public.avatar_field_filled(p_headline, public.avatar_profile_min('headline'))
          and public.avatar_field_filled(p_about, public.avatar_profile_min('about'))
          and (public.avatar_field_filled(p_offer, public.avatar_profile_min('offer'))
            or public.avatar_field_filled(p_seek, public.avatar_profile_min('seek')))
          and (public.avatar_field_filled(p_linkedin, public.avatar_profile_min('linkedin'))
            or public.avatar_field_filled(p_website, public.avatar_profile_min('website'))))));
$$;
$fn$;
  end if;
end $outer$;

-- ---------- 10) Was dem eigenen Konto fehlt ----------
-- Grundlage: my_profile_review() aus 20261127170000. Neu: 'underage', wenn ein Datum eingetragen ist und
--   age_ok() trotzdem nicht trägt. 'birthdate' heißt damit nur noch „fehlt“. Nur das eigene Konto.
create or replace function public.my_profile_review()
returns table (problem text, automatic boolean) language sql stable security definer set search_path = '' as $$
  select case when r.problem = 'birthdate'
                   and exists (select 1 from public.member_birthdates b where b.id = r.id)
              then 'underage' else r.problem end,
         true
  from (select p.id, public.profile_review_problem(p) as problem
          from public.profiles p where p.id = (select auth.uid())) r;
$$;
revoke execute on function public.my_profile_review() from public, anon;
grant execute on function public.my_profile_review() to authenticated;

-- ---------- 11) Frühere Fassung im Schema public entfernen (falls diese Datei schon einmal so lief) ----------
drop function if exists public.member_active(uuid);

-- ---------- 12) Bestand: wartende Profile, denen nichts fehlt ----------
update public.profiles p set status = 'approved'
 where p.status = 'pending' and public.profile_review_problem(p) is null;

notify pgrst, 'reload schema';
commit;
