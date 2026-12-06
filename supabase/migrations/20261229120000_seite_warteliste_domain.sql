-- Warteliste und eigene Domain für die Seite xyntal.com/name.
--
-- Warteliste (an/aus und eigener Satz in waitlist_cards.look: 'wl', 'wl_text')
-- • card_waitlist: Einträge je Konto (E-Mail, Token, bestätigt am). RLS an, keine Policies.
-- • Eintragen geht nur über den App-Server (er verschickt die Bestätigungsmail mit dem Token):
--   service_card_waitlist_join(handle, email) → {state: pending|already|closed|full|invalid, token, name, handle},
--   service_card_waitlist_confirm(token) → handle, service_card_waitlist_leave(token) → handle.
--   Höchstens 100 bestätigte Einträge ohne bezahlten Tarif (Paid/Admin: 100000), höchstens 300 offene
--   Anfragen je Seite und Tag. Offene Anfragen verfallen nach 7 Tagen.
-- • Konto: get_my_card_waitlist() (bestätigte Einträge, offene Anzahl, Grenze), delete_my_card_waitlist_entry(id).
--
-- Eigene Domain (Tarif Business/Enterprise oder Admin)
-- • card_domains: eine Domain je Konto, Token für den DNS-Nachweis (TXT-Eintrag _xyntal.<domain>).
-- • Konto: get_my_card_domain(), set_my_card_domain(domain) (neues Token, unbestätigt), remove_my_card_domain().
-- • App-Server: service_verify_card_domain(uid, domain) nach erfolgreicher DNS-Prüfung.
-- • Öffentlich: resolve_card_domain(domain) → Wunsch-Link der Seite, nur bestätigt, mit gültigem Tarif und
--   öffentlicher, nicht gesperrter Karte. Fragt der Website-Server (Host → Seite) und Caddy vor dem Zertifikat.
--
-- Nach 20261228120000_seite_aussehen_gestaltungspaket.sql ausführen. Darf mehrfach laufen.
-- Test: tests/seite_warteliste_domain.sql
begin;

-- ---------- Warteliste ----------
create table if not exists public.card_waitlist (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  email text not null check (char_length(email) between 3 and 254),
  token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create unique index if not exists card_waitlist_owner_email on public.card_waitlist (owner, lower(email));
create index if not exists card_waitlist_owner_created on public.card_waitlist (owner, created_at);
alter table public.card_waitlist enable row level security;
revoke all on public.card_waitlist from anon, authenticated;

create or replace function public.card_waitlist_limit(p_uid uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when coalesce((select p.is_premium or p.is_admin from public.profiles p where p.id = p_uid), false) then 100000 else 100 end;
$$;
revoke execute on function public.card_waitlist_limit(uuid) from public, anon, authenticated, service_role;

create or replace function public.service_card_waitlist_join(p_handle text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_card public.waitlist_cards%rowtype;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.card_waitlist%rowtype;
  v_look jsonb;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s<>"'',;]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' or char_length(v_email) > 254 then
    return jsonb_build_object('state', 'invalid');
  end if;
  select c.* into v_card from public.waitlist_cards c
    join public.profiles p on p.id = c.user_id
   where c.handle = lower(trim(coalesce(p_handle, ''))) and c.is_public and not public.ban_active(p.banned, p.banned_until);
  if v_card.id is null then return jsonb_build_object('state', 'closed'); end if;
  v_look := public.card_look_clean(v_card.look, v_card.user_id, false);
  if coalesce((v_look->>'wl')::boolean, false) is not true then return jsonb_build_object('state', 'closed'); end if;

  -- Verfallene offene Anfragen dieser Seite entfernen
  delete from public.card_waitlist w where w.owner = v_card.user_id and w.confirmed_at is null and w.created_at < now() - interval '7 days';

  select * into v_row from public.card_waitlist w where w.owner = v_card.user_id and lower(w.email) = v_email;
  if v_row.id is not null and v_row.confirmed_at is not null then
    return jsonb_build_object('state', 'already', 'handle', v_card.handle);
  end if;
  if (select count(*) from public.card_waitlist w where w.owner = v_card.user_id and w.confirmed_at is not null)
     >= public.card_waitlist_limit(v_card.user_id) then
    return jsonb_build_object('state', 'full');
  end if;
  if (select count(*) from public.card_waitlist w where w.owner = v_card.user_id and w.confirmed_at is null
        and w.created_at > now() - interval '1 day') >= 300 then
    return jsonb_build_object('state', 'full');
  end if;
  if v_row.id is not null then
    update public.card_waitlist set token = gen_random_uuid(), created_at = now() where id = v_row.id returning * into v_row;
  else
    insert into public.card_waitlist (owner, email) values (v_card.user_id, v_email) returning * into v_row;
  end if;
  return jsonb_build_object('state', 'pending', 'token', v_row.token, 'handle', v_card.handle, 'name', v_card.name,
                            'text', coalesce(v_look->>'wl_text', ''));
end;
$$;
revoke execute on function public.service_card_waitlist_join(text, text) from public, anon, authenticated;
grant execute on function public.service_card_waitlist_join(text, text) to service_role;

create or replace function public.service_card_waitlist_confirm(p_token uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  update public.card_waitlist w set confirmed_at = coalesce(w.confirmed_at, now())
   where w.token = p_token and (w.confirmed_at is not null or w.created_at > now() - interval '7 days')
  returning w.owner into v_owner;
  if v_owner is null then return null; end if;
  return (select c.handle from public.waitlist_cards c where c.user_id = v_owner limit 1);
end;
$$;
revoke execute on function public.service_card_waitlist_confirm(uuid) from public, anon, authenticated;
grant execute on function public.service_card_waitlist_confirm(uuid) to service_role;

create or replace function public.service_card_waitlist_leave(p_token uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  delete from public.card_waitlist w where w.token = p_token returning w.owner into v_owner;
  if v_owner is null then return null; end if;
  return (select c.handle from public.waitlist_cards c where c.user_id = v_owner limit 1);
end;
$$;
revoke execute on function public.service_card_waitlist_leave(uuid) from public, anon, authenticated;
grant execute on function public.service_card_waitlist_leave(uuid) to service_role;

create or replace function public.get_my_card_waitlist()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return jsonb_build_object(
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'email', w.email, 'confirmed_at', w.confirmed_at)
                                          order by w.confirmed_at desc)
                           from public.card_waitlist w where w.owner = v_uid and w.confirmed_at is not null), '[]'::jsonb),
    'pending', (select count(*) from public.card_waitlist w where w.owner = v_uid and w.confirmed_at is null
                  and w.created_at > now() - interval '7 days'),
    'limit', public.card_waitlist_limit(v_uid));
end;
$$;
revoke execute on function public.get_my_card_waitlist() from public, anon;
grant execute on function public.get_my_card_waitlist() to authenticated;

create or replace function public.delete_my_card_waitlist_entry(p_id bigint)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.card_waitlist w where w.id = p_id and w.owner = auth.uid();
$$;
revoke execute on function public.delete_my_card_waitlist_entry(bigint) from public, anon;
grant execute on function public.delete_my_card_waitlist_entry(bigint) to authenticated;

-- ---------- Eigene Domain ----------
create table if not exists public.card_domains (
  user_id uuid primary key references auth.users(id) on delete cascade,
  domain text not null unique check (char_length(domain) between 4 and 253),
  token text not null,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
alter table public.card_domains enable row level security;
revoke all on public.card_domains from anon, authenticated;

-- Welche Tarife eine eigene Domain haben (profiles.plan, wie der App-Server ihn schreibt)
create or replace function public.card_domain_allowed(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (p.is_admin or p.plan in ('Business', 'Enterprise', 'Enterprise+', 'Works', 'Works Custom'))
                          and not public.ban_active(p.banned, p.banned_until)
                     from public.profiles p where p.id = p_uid), false);
$$;
revoke execute on function public.card_domain_allowed(uuid) from public, anon, authenticated, service_role;

create or replace function public.get_my_card_domain()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return jsonb_build_object('allowed', public.card_domain_allowed(v_uid),
    'domain', (select to_jsonb(d) - 'user_id' - 'created_at' from public.card_domains d where d.user_id = v_uid));
end;
$$;
revoke execute on function public.get_my_card_domain() from public, anon;
grant execute on function public.get_my_card_domain() to authenticated;

create or replace function public.set_my_card_domain(p_domain text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_domain text := lower(btrim(coalesce(p_domain, '')));
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.card_domain_allowed(v_uid) then raise exception 'XYNTAL_DOMAIN:plan' using errcode = '42501'; end if;
  v_domain := regexp_replace(regexp_replace(v_domain, '^https?://', ''), '/.*$', '');
  if v_domain !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$' or char_length(v_domain) > 253
     or v_domain ~ '(^|\.)xyntal\.(com|de)$' then
    raise exception 'XYNTAL_DOMAIN:invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.card_domains d where d.domain = v_domain and d.user_id <> v_uid) then
    raise exception 'XYNTAL_DOMAIN:taken' using errcode = '23505';
  end if;
  insert into public.card_domains (user_id, domain, token)
  values (v_uid, v_domain, 'xyntal-verify=' || replace(gen_random_uuid()::text, '-', ''))
  on conflict (user_id) do update set domain = excluded.domain, token = excluded.token, created_at = now(), verified_at = null
   where public.card_domains.domain is distinct from excluded.domain;
  return public.get_my_card_domain();
end;
$$;
revoke execute on function public.set_my_card_domain(text) from public, anon;
grant execute on function public.set_my_card_domain(text) to authenticated;

create or replace function public.remove_my_card_domain()
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.card_domains where user_id = auth.uid();
$$;
revoke execute on function public.remove_my_card_domain() from public, anon;
grant execute on function public.remove_my_card_domain() to authenticated;

-- Für die DNS-Prüfung: die gespeicherte Domain und ihr Token (nur App-Server)
create or replace function public.service_card_domain_of(p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  return (select jsonb_build_object('domain', d.domain, 'token', d.token, 'verified', d.verified_at is not null,
                                    'allowed', public.card_domain_allowed(p_uid))
            from public.card_domains d where d.user_id = p_uid);
end;
$$;
revoke execute on function public.service_card_domain_of(uuid) from public, anon, authenticated;
grant execute on function public.service_card_domain_of(uuid) to service_role;

create or replace function public.service_verify_card_domain(p_uid uuid, p_domain text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.service_caller_ok() then raise exception 'service role only' using errcode = '42501'; end if;
  update public.card_domains set verified_at = now()
   where user_id = p_uid and domain = lower(btrim(coalesce(p_domain, ''))) and public.card_domain_allowed(p_uid);
  return found;
end;
$$;
revoke execute on function public.service_verify_card_domain(uuid, text) from public, anon, authenticated;
grant execute on function public.service_verify_card_domain(uuid, text) to service_role;

create or replace function public.resolve_card_domain(p_domain text)
returns text language sql stable security definer set search_path = '' as $$
  select c.handle
    from public.card_domains d
    join public.waitlist_cards c on c.user_id = d.user_id and c.is_public and c.handle is not null
   where d.domain = lower(btrim(coalesce(p_domain, ''))) and d.verified_at is not null
     and public.card_domain_allowed(d.user_id)
   limit 1;
$$;
revoke execute on function public.resolve_card_domain(text) from public;
grant execute on function public.resolve_card_domain(text) to anon, authenticated;

commit;
