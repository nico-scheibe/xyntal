-- Live-Objekte nachtragen: Was auf der Live-Datenbank existiert, aber in keiner Repo-Datei stand.
--
-- WARUM: Diese Objekte wurden direkt auf der Live-Datenbank angelegt (selbst gehostetes Supabase) und standen in
--   keiner Datei. Ein Neuaufbau aus dem Repo hätte sie verloren. Am 2.12.2026 von live ausgelesen
--   (pg_get_functiondef, pg_trigger, pg_policies, information_schema.columns, ACL aus pg_proc.proacl) und hier
--   wortgleich übernommen. Bis auf die zwei Rechte unter ABWEICHUNG bildet die Datei den Stand vom 2.12.2026 ab und
--   ändert auf der Live-Datenbank nichts. Rümpfe nicht "verbessern" – sonst stimmt die Datei nicht mehr mit live überein.
--   Abweichung vom ausgelesenen Text sonst nur: Schema-Qualifizierung, wo pg_get_functiondef sie weglässt
--   (Argumenttyp public.beta_applications, Trigger-Funktionen public.*).
--
-- ABWEICHUNG VOM LIVE-STAND VOM 2.12.2026, BEWUSST (Datenschutzlücke, Entscheidung des Nutzers):
--   1) public.beta_review_problem(public.beta_applications): EXECUTE nur noch für service_role, nicht mehr für anon
--      und authenticated. Die Funktion ist security definer und prüft kein auth.uid(). Über PostgREST konnte damit
--      jeder für beliebige E-Mails abfragen, ob es eine abgelehnte oder gelöschte Bewerbung gibt, und für
--      Profil-IDs, ob das Konto gesperrt ist. Aufrufer sind nur auto_review_beta_application() und my_beta_review(),
--      beide security definer (laufen als Eigentümer); kein Client in Website oder App ruft sie direkt auf.
--   2) Sequenz public.beta_application_events_id_seq: Rechte nur noch für service_role (all), nicht mehr für anon
--      und authenticated. In die Tabelle schreiben nur log_deleted_beta_application() und
--      revise_my_beta_application(), beide security definer; die Tabellenrechte bleiben wie live.
--   Die Datei wird deshalb live eingespielt; das ändert genau diese beiden Rechte.
--
-- ENTHÄLT:
--   Spalten in public.beta_applications:
--     auto_review_code text, auto_review_note text, auto_reviewed_at timestamptz, auto_accepted_at timestamptz
--     (nullable, ohne Default) und review_locked boolean not null default false
--   Tabelle public.beta_application_events (Verlauf: gelöschte und überarbeitete Bewerbungen) wie im pg_dump
--     vom 2.12.2026: Spalten, Check, Identity, Primärschlüssel, zwei Indizes, Fremdschlüssel auf auth.users,
--     RLS mit den Regeln "2FA erzwingen" (RESTRICTIVE) und "Bewerbungsverlauf lesen (Admins)", Rechte auf Tabelle
--     und Sequenz. Die Tabellenrechte sind dieselben wie in 20261117150000_tabellenrechte_zurueck.sql (dort nur
--     anon/authenticated; service_role-ALL und die Sequenzrechte kommen hier dazu). Sequenz abweichend von live nur
--     für service_role (siehe ABWEICHUNG). Steht vor den Funktionen.
--   Funktionen (Rechte je Funktion wie live: EXECUTE für anon, authenticated, service_role; rls_auto_enable
--   zusätzlich für PUBLIC; beta_review_problem abweichend nur service_role, siehe ABWEICHUNG; Owner wird nicht gesetzt):
--     auto_review_beta_application(), beta_norm(text), beta_review_hint(text), beta_review_note(text),
--     beta_review_problem(beta_applications), beta_text_problem(text, integer, integer), enforce_message_update(),
--     log_deleted_beta_application(), my_beta_review(), recheck_beta_on_confirm(), recheck_beta_on_identity(),
--     revise_my_beta_application(text, text, text), rls_auto_enable()
--     rls_auto_enable() ist eine Event-Trigger-Funktion; live hängt KEIN Event-Trigger an ihr, deshalb hier auch keiner.
--   Trigger:
--     beta_application_auto_review (BEFORE INSERT OR UPDATE) und beta_application_deleted (AFTER DELETE) auf
--     public.beta_applications, recheck_beta_on_confirm (AFTER UPDATE OF email_confirmed_at) auf auth.users,
--     recheck_beta_on_identity (AFTER INSERT) auf auth.identities
--   Storage: Eimer xyntal-app-files (privat, ohne Größen- und Typ-Grenze) und die Regeln
--     "xyntal app files read" (SELECT), "xyntal app files write" (INSERT) und "xyntal app files delete" (DELETE)
--     auf storage.objects. Die drei Regeln brauchen xyntal_app.file_permission(uuid) aus dem Repo der nativen App.
--     Fehlt die Funktion (Neuaufbau nur aus diesem Repo), werden sie übersprungen (raise notice) statt abzubrechen;
--     dann diese Datei nach dem Schema der App erneut ausführen (siehe ERNEUT AUSFÜHREN unten). Live existiert
--     die Funktion, dort greift der normale Weg.
--
-- ABLÖSUNG: enforce_message_update() ersetzt hier die Fassung aus 20261028140000_message_features.sql. Live ist sie
--   neuer (Ausnahme für service_role, die App-Brücke). Auch die Rechte folgen live: anon und authenticated haben
--   dort EXECUTE, anders als das revoke in 20261028140000. 20261028140000 danach nicht mehr allein einspielen,
--   sonst fällt die service_role-Ausnahme weg – dann diese Datei erneut ausführen (siehe ERNEUT AUSFÜHREN unten).
--
-- NICHT IN DIESER DATEI: Schema xyntal_app mit xyntal_app.file_permission(uuid) (Anlage im Repo der nativen App).
--
-- ERNEUT AUSFÜHREN: Ein zweiter Lauf scheitert nicht (Transaktion, if not exists / drop if exists), aber er
--   setzt Funktionsrümpfe, Funktionsrechte, Trigger, die Rechte auf beta_application_events und die Storage-Regeln
--   auf den Stand vom 2.12.2026 ZURÜCK. Nicht nach späteren Migrationen erneut einspielen, die eines dieser
--   Objekte ändern (zum Beispiel Sicherheits-Migrationen, die Rechte entziehen oder Rümpfe ersetzen) – oder
--   diese späteren Migrationen danach erneut einspielen.
--
-- Ausführen im Supabase SQL Editor als postgres. Läuft als Transaktion.

begin;

-- ---------- Spalten ----------
alter table public.beta_applications add column if not exists auto_review_code text;
alter table public.beta_applications add column if not exists auto_review_note text;
alter table public.beta_applications add column if not exists auto_reviewed_at timestamptz;
alter table public.beta_applications add column if not exists auto_accepted_at timestamptz;
alter table public.beta_applications add column if not exists review_locked boolean not null default false;

-- ---------- beta_application_events (wie live, pg_dump vom 2.12.2026) ----------
create table if not exists public.beta_application_events (
    id bigint NOT NULL GENERATED ALWAYS AS IDENTITY (
        SEQUENCE NAME public.beta_application_events_id_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1
    ),
    user_id uuid,
    email_hash text DEFAULT ''::text NOT NULL,
    event text NOT NULL,
    status text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT beta_application_events_event_check CHECK ((event = ANY (ARRAY['geloescht'::text, 'ueberarbeitet'::text]))),
    CONSTRAINT beta_application_events_pkey PRIMARY KEY (id),
    CONSTRAINT beta_application_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
create index if not exists beta_application_events_hash_idx on public.beta_application_events using btree (email_hash);
create index if not exists beta_application_events_user_idx on public.beta_application_events using btree (user_id, event, created_at desc);

alter table public.beta_application_events enable row level security;
drop policy if exists "2FA erzwingen" on public.beta_application_events;
CREATE POLICY "2FA erzwingen" ON public.beta_application_events AS RESTRICTIVE TO authenticated USING (( SELECT public.mfa_ok() AS mfa_ok)) WITH CHECK (( SELECT public.mfa_ok() AS mfa_ok));
drop policy if exists "Bewerbungsverlauf lesen (Admins)" on public.beta_application_events;
CREATE POLICY "Bewerbungsverlauf lesen (Admins)" ON public.beta_application_events FOR SELECT TO authenticated USING (( SELECT public.is_admin() AS is_admin));

revoke all on table public.beta_application_events from public, anon, authenticated;
grant all on table public.beta_application_events to service_role;
grant select on table public.beta_application_events to authenticated;
-- Sequenz: abweichend von live nur service_role (siehe ABWEICHUNG im Kopf)
revoke all on sequence public.beta_application_events_id_seq from public, anon, authenticated;
grant all on sequence public.beta_application_events_id_seq to service_role;

-- ---------- Funktionen (wortgleich zu live) ----------
CREATE OR REPLACE FUNCTION public.auto_review_beta_application()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_problem text;
begin
  -- Statusänderung von außen (Admin-Bereich, App-Server) = menschliche Entscheidung
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.review_locked := true;
  end if;
  if new.status <> 'neu' or new.review_locked then
    return new;
  end if;
  v_problem := public.beta_review_problem(new);
  new.auto_reviewed_at := now();
  if v_problem is not null then
    new.auto_review_code := v_problem;
  elsif coalesce((select s.enabled from public.site_settings s where s.key = 'auto_accept_beta'), false) then
    new.status := 'angenommen';
    new.auto_accepted_at := now();
    new.auto_review_code := 'ok';
  else
    new.auto_review_code := 'aus';
  end if;
  new.auto_review_note := public.beta_review_note(new.auto_review_code);
  return new;
end;
$function$
;
revoke all on function public.auto_review_beta_application() from public, anon, authenticated;
grant execute on function public.auto_review_beta_application() to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.beta_norm(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select regexp_replace(lower(coalesce(p, '')), '[^[:alnum:]äöüÄÖÜß]', '', 'g');
$function$
;
revoke all on function public.beta_norm(text) from public, anon, authenticated;
grant execute on function public.beta_norm(text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.beta_review_hint(p_code text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_code = 'email' then 'Bestätige noch deine E-Mail-Adresse über den Link in unserer Mail. Danach wird deine Bewerbung automatisch geprüft.'
    when p_code in ('motivation_kurz', 'motivation_woerter') then 'Erzähl noch etwas mehr darüber, was du mit Xyntal vorhast: wen du suchst, wobei du Unterstützung brauchst und was du ausprobieren möchtest. Ein paar ganze Sätze reichen schon.'
    when p_code = 'motivation_wiederholung' then 'In deiner Antwort wiederholen sich viele Wörter. Beschreib in ein paar eigenen Sätzen, was du vorhast und wen du suchst.'
    when p_code = 'motivation_unsinn' then 'Deine Antwort auf „Was möchtest du mit Xyntal erreichen?“ ist schwer zu lesen. Schreib in ein paar ganzen Sätzen, was du vorhast und wen du suchst.'
    when p_code = 'motivation_link' then 'Ein Link allein verrät noch nicht, was du vorhast. Schreib in ein paar Sätzen dazu, was du mit Xyntal erreichen möchtest. Den Link kannst du im Feld „Link zu dir“ angeben.'
    when p_code like 'projekt_%' then 'Bei „Woran arbeitest du gerade?“ reicht ein klarer Satz, zum Beispiel „eine App für Hofläden“ oder „noch nichts, ich will mitbauen“. Du kannst das Feld auch leer lassen.'
    when p_code = 'doppelt' then 'Deine beiden Antworten sind fast gleich. Erzähl bei „Was möchtest du mit Xyntal erreichen?“ noch etwas mehr, als bei „Woran arbeitest du gerade?“ steht.'
    when p_code = 'kopie' then 'Beschreib bitte in deinen eigenen Worten, was du mit Xyntal vorhast und wen du suchst.'
    else null
  end;
$function$
;
revoke all on function public.beta_review_hint(text) from public, anon, authenticated;
grant execute on function public.beta_review_hint(text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.beta_review_note(p_code text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_code is null then null
    when p_code = 'ok' then 'Automatisch angenommen: alle Prüfungen bestanden.'
    when p_code = 'aus' then 'Hätte alle Prüfungen bestanden – die Automatik ist abgeschaltet (site_settings.auto_accept_beta).'
    when p_code = 'kein_konto' then 'Alte Bewerbung ohne Konto – bitte von Hand prüfen.'
    when p_code = 'email' then 'E-Mail noch nicht bestätigt (und keine Anmeldung über Apple/Google). Wird nach der Bestätigung automatisch neu geprüft.'
    when p_code = 'gesperrt' then 'Das Konto ist gesperrt.'
    when p_code = 'abgelehnt' then 'Profil oder eine frühere Bewerbung dieses Kontos wurde abgelehnt.'
    when p_code = 'erneut' then 'Erneute Bewerbung, nachdem eine frühere gelöscht wurde – bitte von Hand prüfen.'
    when p_code = 'zeit' then 'Keine Angabe zur Zeit pro Woche.'
    when p_code = 'doppelt' then 'Projekt und Motivation sind (fast) derselbe Text.'
    when p_code = 'kopie' then 'Motivation ist wortgleich mit einer anderen Bewerbung.'
    when p_code = 'limit' then 'Mehr als 20 automatische Annahmen in der letzten Stunde – zur Sicherheit von Hand prüfen.'
    when p_code like 'inhalt_%' then 'Der Schutzfilter hat angeschlagen (' || substr(p_code, 8) || ').'
    when p_code like 'motivation_%' or p_code like 'projekt_%' then
      case when p_code like 'motivation_%' then 'Motivation' else 'Projektangabe' end || ': ' ||
      case split_part(p_code, '_', 2)
        when 'kurz' then case when p_code like 'motivation_%' then 'ohne Links kürzer als 80 Zeichen.' else 'kürzer als 5 Zeichen.' end
        when 'woerter' then case when p_code like 'motivation_%' then 'weniger als 10 Wörter.' else 'kein ganzes Wort.' end
        when 'wiederholung' then 'fast nur dieselben Wörter.'
        when 'unsinn' then 'sieht nach Zeichensalat aus (Tastaturmuster, Buchstabenketten oder kaum Buchstaben).'
        when 'link' then 'besteht fast nur aus Links.'
        else p_code
      end
    else p_code
  end;
$function$
;
revoke all on function public.beta_review_note(text) from public, anon, authenticated;
grant execute on function public.beta_review_note(text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.beta_review_problem(b public.beta_applications)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_project text := btrim(coalesce(b.project, ''));
  v_why     text := btrim(coalesce(b.why, ''));
  v_hash    text := md5(lower(btrim(coalesce(b.email, ''))));
  v_pn      text := public.beta_norm(b.project);
  v_wn      text := public.beta_norm(b.why);
  v_code    text;
  v_found   text;
begin
  if b.user_id is null then return 'kein_konto'; end if;
  if not exists (select 1 from auth.users u where u.id = b.user_id and u.email_confirmed_at is not null)
     and not exists (select 1 from auth.identities i where i.user_id = b.user_id and i.provider <> 'email') then
    return 'email';
  end if;
  if exists (select 1 from public.profiles p where p.id = b.user_id
              and p.banned and (p.banned_until is null or p.banned_until > now())) then
    return 'gesperrt';
  end if;
  if exists (select 1 from public.profiles p where p.id = b.user_id and p.status = 'rejected')
     or exists (select 1 from public.beta_applications o
                 where o.id <> b.id and o.status = 'abgelehnt' and (o.user_id = b.user_id or o.email = b.email))
     or exists (select 1 from public.beta_application_events e
                 where e.event = 'geloescht' and e.status = 'abgelehnt' and (e.user_id = b.user_id or e.email_hash = v_hash)) then
    return 'abgelehnt';
  end if;
  if exists (select 1 from public.beta_application_events e
              where e.event = 'geloescht' and (e.user_id = b.user_id or e.email_hash = v_hash)) then
    return 'erneut';
  end if;
  if b.hours is null or b.hours not in ('1-2', '3-5', '6+') then return 'zeit'; end if;

  v_code := public.beta_text_problem(v_why, 80, 10);
  if v_code is not null then return 'motivation_' || v_code; end if;
  if v_project <> '' then
    v_code := public.beta_text_problem(v_project, 5, 1);
    if v_code is not null then return 'projekt_' || v_code; end if;
    -- dieselbe Antwort in beide Felder kopiert (oder die Motivation ist nur das Projekt)
    if v_pn <> '' and (v_pn = v_wn or char_length(replace(v_wn, v_pn, '')) < 20) then
      return 'doppelt';
    end if;
  end if;
  if exists (select 1 from public.beta_applications o
              where o.id <> b.id and public.beta_norm(o.why) = v_wn) then
    return 'kopie';
  end if;

  -- Schutzfilter nur, wenn 20261028150000_content_safety.sql ausgeführt ist.
  if to_regprocedure('public.content_problem(text)') is not null then
    execute 'select public.content_problem($1)' into v_found
      using concat_ws(' ', b.project, b.why, b.link);
    if v_found is not null then return 'inhalt_' || v_found; end if;
  end if;

  -- Bremse: höchstens 20 automatische Annahmen pro Stunde (nicht beim einmaligen Nachholen unten)
  if coalesce(current_setting('xyntal.beta_backfill', true), '') <> 'on'
     and (select count(*) from public.beta_applications o
           where o.auto_accepted_at > now() - interval '1 hour' and o.id <> b.id) >= 20 then
    return 'limit';
  end if;
  return null;
end;
$function$
;
revoke all on function public.beta_review_problem(public.beta_applications) from public, anon, authenticated;
-- abweichend von live nur service_role (siehe ABWEICHUNG im Kopf)
grant execute on function public.beta_review_problem(public.beta_applications) to service_role;

CREATE OR REPLACE FUNCTION public.beta_text_problem(p_text text, p_min_chars integer, p_min_words integer)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  -- Buchstaben, auch Umlaute in einer Datenbank mit C-Locale
  c_l      constant text := '[:alpha:]äöüÄÖÜßéèêëàáâíìîïóòôúùûñçÉÈÀÁÍÓÚÑÇ';
  c_vowel  constant text := '[aeiouyäöüéèêëàáâíìîïóòôúùûAEIOUYÄÖÜÉÈÀÁÍÓÚ]';
  v_text   text := btrim(coalesce(p_text, ''));
  v_plain  text;
  v_low    text;
  v_chars  int;
  v_letters int;
  v_words  int;
  v_distinct int;
  v_novowel int;
  v_longnovowel int;
begin
  -- Links zählen nicht als Antwort
  v_plain := regexp_replace(v_text, '(https?://|www\.)\S+', ' ', 'gi');
  v_plain := regexp_replace(v_plain,
    '[[:alnum:]-]+(\.[[:alnum:]-]+)*\.(com|de|io|net|org|app|dev|ai|co|me|eu|at|ch|xyz|info|biz|ly|gg|so|to)\M(/\S*)?',
    ' ', 'gi');
  v_plain := btrim(regexp_replace(v_plain, '\s+', ' ', 'g'));
  v_low := lower(v_plain);

  if char_length(v_plain) < p_min_chars then
    if char_length(v_text) >= p_min_chars and v_plain <> v_text then return 'link'; end if;
    return 'kurz';
  end if;

  select count(*), count(distinct w),
         count(*) filter (where w !~ c_vowel),
         count(*) filter (where w !~ c_vowel and char_length(w) >= 8)
    into v_words, v_distinct, v_novowel, v_longnovowel
    from regexp_split_to_table(v_low, '[^' || c_l || ']+') w
   where char_length(w) >= 2;

  if v_words < p_min_words then return 'woerter'; end if;
  if v_distinct < ceil(p_min_words * 0.7) or v_distinct::numeric / v_words < 0.4 then
    return 'wiederholung';
  end if;

  v_chars := char_length(regexp_replace(v_plain, '\s', '', 'g'));
  v_letters := char_length(regexp_replace(v_plain, '[^' || c_l || ']', '', 'g'));
  if v_letters < 0.6 * v_chars then return 'unsinn'; end if;
  if v_low ~ ('([' || c_l || '])\1{3,}') then return 'unsinn'; end if;            -- aaaa
  if v_low ~ ('([' || c_l || ']{2,4})\1{3,}') then return 'unsinn'; end if;       -- asdasdasdasd
  if v_low ~ '(qwer|werty|ertzu|rtzui|tzuio|zuiop|asdf|sdfg|dfgh|fghj|ghjk|hjkl|yxcv|zxcv|xcvb|cvbn|vbnm)' then
    return 'unsinn';                                                               -- Tastaturmuster
  end if;
  if v_longnovowel > 0 or (v_words >= 3 and v_novowel::numeric / v_words > 0.3) then
    return 'unsinn';                                                               -- dkfjslkdfj
  end if;
  return null;
end;
$function$
;
revoke all on function public.beta_text_problem(text, integer, integer) from public, anon, authenticated;
grant execute on function public.beta_text_problem(text, integer, integer) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_message_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  soft_deleting boolean;
  editing boolean;
  marking_read boolean;
begin
  -- Die App-Brücke (Xyntal-Server mit service_role-Schlüssel) spiegelt Bearbeiten und Löschen
  -- aus der Desktop-App. Sie hat kein auth.uid(); geprüft hat der App-Server bereits, dass
  -- der Absender selbst ändert. Unveränderliche Felder bleiben trotzdem gesperrt.
  if coalesce((select auth.role()), '') = 'service_role' then
    if new.sender_id is distinct from old.sender_id
       or new.recipient_id is distinct from old.recipient_id
       or new.created_at is distinct from old.created_at
       or new.id is distinct from old.id then
      raise exception 'Diese Felder dürfen nicht geändert werden.';
    end if;
    if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
      raise exception 'Gelöschte Nachrichten können nicht wiederhergestellt werden.';
    end if;
    return new;
  end if;

  if new.sender_id is distinct from old.sender_id
     or new.recipient_id is distinct from old.recipient_id
     or new.created_at is distinct from old.created_at
     or new.reply_to is distinct from old.reply_to
     or new.id is distinct from old.id then
    raise exception 'Diese Felder dürfen nicht geändert werden.';
  end if;

  soft_deleting := old.deleted_at is null and new.deleted_at is not null;
  editing := (new.body is distinct from old.body or new.edited_at is distinct from old.edited_at)
             and not soft_deleting;
  marking_read := new.read_at is distinct from old.read_at;

  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception 'Gelöschte Nachrichten können nicht wiederhergestellt werden.';
  end if;

  if soft_deleting then
    if uid is distinct from old.sender_id then
      raise exception 'Nur der Absender kann die Nachricht löschen.';
    end if;
    -- Inhalt hier schon leeren, damit soft_delete_message und reply_to-Schutz nicht kollidieren
    new.body := '';
    new.reply_to := null;
    return new;
  end if;

  if editing then
    if uid is distinct from old.sender_id then
      raise exception 'Nur der Absender kann die Nachricht bearbeiten.';
    end if;
    if old.deleted_at is not null then
      raise exception 'Gelöschte Nachrichten können nicht bearbeitet werden.';
    end if;
    if old.created_at <= now() - interval '15 minutes' then
      raise exception 'Bearbeiten ist nur innerhalb von 15 Minuten möglich.';
    end if;
    if new.edited_at is null then
      new.edited_at := now();
    end if;
  end if;

  if marking_read then
    if uid is distinct from old.recipient_id then
      raise exception 'Nur der Empfänger kann als gelesen markieren.';
    end if;
    if new.body is distinct from old.body
       or new.edited_at is distinct from old.edited_at
       or new.deleted_at is distinct from old.deleted_at then
      raise exception 'Beim Lesen dürfen keine anderen Felder geändert werden.';
    end if;
  end if;

  if not soft_deleting and not editing and not marking_read and new is distinct from old then
    raise exception 'Ungültige Nachrichtenänderung.';
  end if;

  return new;
end;
$function$
;
revoke all on function public.enforce_message_update() from public, anon, authenticated;
grant execute on function public.enforce_message_update() to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.log_deleted_beta_application()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.beta_application_events (user_id, email_hash, event, status)
  values (old.user_id, md5(lower(btrim(old.email))), 'geloescht', old.status);
  return old;
end;
$function$
;
revoke all on function public.log_deleted_beta_application() from public, anon, authenticated;
grant execute on function public.log_deleted_beta_application() to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_beta_review()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_row     public.beta_applications%rowtype;
  v_problem text;
  v_hint    text;
  v_auto    boolean;
begin
  if auth.uid() is null then return null; end if;
  select * into v_row from public.beta_applications where user_id = auth.uid();
  if not found then return null; end if;
  v_auto := not v_row.review_locked
            and coalesce((select s.enabled from public.site_settings s where s.key = 'auto_accept_beta'), false);
  if v_row.status = 'neu' and not v_row.review_locked then
    v_problem := public.beta_review_problem(v_row);
    v_hint := public.beta_review_hint(v_problem);
  end if;
  return jsonb_build_object(
    'status', v_row.status,
    'automatic', v_auto,
    'auto_accepted', v_row.auto_accepted_at is not null and v_row.status = 'angenommen',
    -- nur Gründe, die das Mitglied selbst beheben kann
    'problem', case when v_hint is not null then v_problem end,
    'hint', v_hint,
    'editable', v_hint is not null and v_problem <> 'email',
    'project', v_row.project, 'why', v_row.why, 'link', v_row.link);
end;
$function$
;
revoke all on function public.my_beta_review() from public, anon, authenticated;
grant execute on function public.my_beta_review() to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recheck_beta_on_confirm()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    update public.beta_applications set status = status
     where user_id = new.id and status = 'neu' and not review_locked;
  end if;
  return new;
end;
$function$
;
revoke all on function public.recheck_beta_on_confirm() from public, anon, authenticated;
grant execute on function public.recheck_beta_on_confirm() to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recheck_beta_on_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.provider <> 'email' then
    update public.beta_applications set status = status
     where user_id = new.user_id and status = 'neu' and not review_locked;
  end if;
  return new;
end;
$function$
;
revoke all on function public.recheck_beta_on_identity() from public, anon, authenticated;
grant execute on function public.recheck_beta_on_identity() to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.revise_my_beta_application(p_project text, p_why text, p_link text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid  uuid := auth.uid();
  v_row  public.beta_applications%rowtype;
  v_why  text := btrim(coalesce(p_why, ''));
  v_proj text := btrim(coalesce(p_project, ''));
  v_link text := btrim(coalesce(p_link, ''));
begin
  if v_uid is null then
    raise exception 'Für die Bewerbung brauchst du ein Xyntal-Konto.' using errcode = '42501';
  end if;
  select * into v_row from public.beta_applications where user_id = v_uid for update;
  if not found then
    raise exception 'Du hast dich noch nicht beworben.' using errcode = 'P0002';
  end if;
  if v_row.status <> 'neu' or v_row.review_locked then
    raise exception 'Deine Bewerbung wird schon persönlich geprüft und lässt sich nicht mehr ändern.' using errcode = '42501';
  end if;
  if (select count(*) from public.beta_application_events e
       where e.user_id = v_uid and e.event = 'ueberarbeitet' and e.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Du hast deine Bewerbung heute schon oft überarbeitet. Bitte versuch es morgen noch einmal.' using errcode = '54000';
  end if;
  if char_length(v_why) < 80 then
    raise exception 'Erzähl mir etwas mehr über dein Vorhaben – mindestens 80 Zeichen.' using errcode = '22023';
  end if;
  if char_length(v_why) > 1500 or char_length(v_proj) > 200 or char_length(v_link) > 300 then
    raise exception 'Deine Antwort ist zu lang.' using errcode = '22023';
  end if;
  if v_link <> '' and v_link !~* '^https?://' then
    v_link := 'https://' || v_link;
  end if;
  insert into public.beta_application_events (user_id, email_hash, event, status)
  values (v_uid, md5(lower(btrim(v_row.email))), 'ueberarbeitet', v_row.status);
  update public.beta_applications set project = v_proj, why = v_why, link = v_link where id = v_row.id;
  return public.my_beta_review();
end;
$function$
;
revoke all on function public.revise_my_beta_application(text, text, text) from public, anon, authenticated;
grant execute on function public.revise_my_beta_application(text, text, text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
grant execute on function public.rls_auto_enable() to public, anon, authenticated, service_role;

-- ---------- Trigger (wie live) ----------
drop trigger if exists beta_application_auto_review on public.beta_applications;
CREATE TRIGGER beta_application_auto_review BEFORE INSERT OR UPDATE ON public.beta_applications FOR EACH ROW EXECUTE FUNCTION public.auto_review_beta_application();
drop trigger if exists beta_application_deleted on public.beta_applications;
CREATE TRIGGER beta_application_deleted AFTER DELETE ON public.beta_applications FOR EACH ROW EXECUTE FUNCTION public.log_deleted_beta_application();
drop trigger if exists recheck_beta_on_confirm on auth.users;
CREATE TRIGGER recheck_beta_on_confirm AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.recheck_beta_on_confirm();
drop trigger if exists recheck_beta_on_identity on auth.identities;
CREATE TRIGGER recheck_beta_on_identity AFTER INSERT ON auth.identities FOR EACH ROW EXECUTE FUNCTION public.recheck_beta_on_identity();

-- ---------- Storage: Eimer der nativen App (wie live) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('xyntal-app-files', 'xyntal-app-files', false, null, null)
on conflict (id) do nothing;

-- Regeln nur, wenn xyntal_app.file_permission(uuid) existiert (kommt aus dem Repo der nativen App).
do $$
begin
  if to_regprocedure('xyntal_app.file_permission(uuid)') is null then
    raise notice 'xyntal_app.file_permission(uuid) fehlt: Regeln "xyntal app files read/write/delete" übersprungen. Nach dem Schema der nativen App diese Datei erneut ausführen.';
    return;
  end if;
  drop policy if exists "xyntal app files read" on storage.objects;
  create policy "xyntal app files read" on storage.objects as PERMISSIVE for SELECT to authenticated
    using (((bucket_id = 'xyntal-app-files'::text) AND (xyntal_app.file_permission(((storage.foldername(name))[1])::uuid) IS NOT NULL)));
  drop policy if exists "xyntal app files write" on storage.objects;
  create policy "xyntal app files write" on storage.objects as PERMISSIVE for INSERT to authenticated
    with check (((bucket_id = 'xyntal-app-files'::text) AND (xyntal_app.file_permission(((storage.foldername(name))[1])::uuid) = 'edit'::text)));
  drop policy if exists "xyntal app files delete" on storage.objects;
  create policy "xyntal app files delete" on storage.objects as PERMISSIVE for DELETE to authenticated
    using (((bucket_id = 'xyntal-app-files'::text) AND (xyntal_app.file_permission(((storage.foldername(name))[1])::uuid) = 'edit'::text)));
end $$;

notify pgrst, 'reload schema';
commit;
