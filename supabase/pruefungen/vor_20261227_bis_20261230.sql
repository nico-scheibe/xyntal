-- Prüfung vor den Migrationen 20261227120000 bis 20261230120000 (Seite: Statistik, Aussehen,
-- Warteliste, Domain, Claude-Connector). Ändert nichts; listet nur, was in der Datenbank fehlt.
-- Leere Ausgabe (0 Zeilen) heißt: alles da.
select 'fehlt: ' || what as pruefung from (values
  ('Tabelle public.profiles',               to_regclass('public.profiles') is not null),
  ('Tabelle public.waitlist_cards',         to_regclass('public.waitlist_cards') is not null),
  ('Tabelle public.profile_links',          to_regclass('public.profile_links') is not null),
  ('Tabelle public.design_unlocks',         to_regclass('public.design_unlocks') is not null),
  ('Tabelle public.design_unlock_log',      to_regclass('public.design_unlock_log') is not null),
  ('Funktion public.ban_active(boolean,timestamptz)', to_regprocedure('public.ban_active(boolean,timestamptz)') is not null),
  ('Funktion public.card_contact_hidden(uuid)',       to_regprocedure('public.card_contact_hidden(uuid)') is not null),
  ('Funktion public.link_limit(uuid)',                to_regprocedure('public.link_limit(uuid)') is not null),
  ('Funktion public.service_caller_ok()',             to_regprocedure('public.service_caller_ok()') is not null),
  ('Funktion public.exclusive_designs()',             to_regprocedure('public.exclusive_designs()') is not null)
) as t(what, ok)
where not ok
union all
select 'fehlt: Spalte ' || tbl || '.' || col from (values
  ('profiles','is_admin'),('profiles','is_premium'),('profiles','is_verified'),('profiles','is_beta_tester'),
  ('profiles','plan'),('profiles','banned'),('profiles','banned_until'),('profiles','banner_path'),('profiles','avatar_path'),
  ('profiles','headline'),('profiles','about'),('profiles','offer'),('profiles','seek'),
  ('profiles','linkedin'),('profiles','instagram'),('profiles','website'),
  ('waitlist_cards','page'),('waitlist_cards','page_views'),('waitlist_cards','lang'),('waitlist_cards','design'),
  ('profile_links','clicks'),('profile_links','position'),('profile_links','active'),('profile_links','icon'),
  ('design_unlocks','design'),('design_unlocks','revoked_at'),('design_unlocks','revoke_seen'),('design_unlock_log','design')
) as c(tbl, col)
where not exists (select 1 from information_schema.columns i
                  where i.table_schema = 'public' and i.table_name = c.tbl and i.column_name = c.col);
