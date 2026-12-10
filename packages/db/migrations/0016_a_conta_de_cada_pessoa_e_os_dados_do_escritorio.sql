-- 0016 · a conta de cada pessoa e os dados do escritorio · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- The settings of F1 (docs/PLANO.md 4.2 and 6, F1; parity ID-020, ID-021, ID-022, ID-039, ID-042). What is the
-- person's own lives with the person, never with a firm: their WhatsApp, their time zone, whether the platform's news
-- reach them by e-mail (core.person_settings) and their registrations at the bar (core.bar_registrations). Where the
-- firm is, for the power of attorney (CPC, art. 105, §§ 2º and 3º, and art. 287), is the firm's typed configuration
-- (core.firm_profile), never a column of core.firms.

-- Each person's WhatsApp is their own mobile, required in their setup (the owner, 2026-11-14): a hearing is linked to
-- the person by it, so it is never the firm's number nor a colleague's (the commands refuse both). Kept as WhatsApp
-- writes it: 55, the area code, the 9 and eight digits. The time zone is validated against the server's list by the
-- command that sets it. A row exists once the person sets anything; until then the defaults are read.
create table core.person_settings (
  user_id uuid primary key references core.profiles (id) on delete cascade,
  whatsapp text,
  time_zone text not null default 'America/Sao_Paulo',
  news_by_email boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint person_settings_whatsapp check (whatsapp is null or whatsapp ~ '^55[1-9][1-9]9[0-9]{8}$'),
  constraint person_settings_time_zone check (char_length(time_zone) between 3 and 64)
);

-- A lawyer's registrations at the bar: one principal and any supplementary, one per state. The number is kept as the
-- bar writes it, digits and the letter some sections append, with no zeros before it: "012345" and "12345" are one
-- registration, and the courts' gazette is read by it (F6), so a registration is one person's in the whole platform.
create table core.bar_registrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references core.profiles (id) on delete cascade,
  uf text not null,
  number text not null,
  kind text not null default 'principal',
  created_at timestamptz not null default now(),
  constraint bar_registrations_uf check (uf in ('AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS',
    'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO')),
  constraint bar_registrations_number check (number ~ '^[1-9][0-9]{0,6}[A-Z]?$'),
  constraint bar_registrations_kind check (kind in ('principal', 'suplementar')),
  constraint bar_registrations_one unique (uf, number),
  constraint bar_registrations_state unique (user_id, uf)
);
create unique index bar_registrations_principal on core.bar_registrations (user_id) where kind = 'principal';

-- Where the firm is: the address whole or none (the CEP, the street, the city and the state; the number, the complement
-- and the district when it has them), its professional e-mail and, when it is a society of lawyers, its registration
-- at the bar. A firm that gave nothing is never stopped: its setup and its papers say what is missing.
create table core.firm_profile (
  org_id uuid primary key references core.firms (id) on delete cascade,
  postal_code text,
  street text,
  number text,
  complement text,
  district text,
  city text,
  uf text,
  email text,
  society_uf text,
  society_number text,
  updated_at timestamptz not null default now(),
  constraint firm_profile_postal_code check (postal_code is null or postal_code ~ '^[0-9]{8}$'),
  constraint firm_profile_address check (
    (postal_code is null) = (street is null) and (postal_code is null) = (city is null)
    and (postal_code is null) = (uf is null)
    and (postal_code is not null or (number is null and complement is null and district is null))
  ),
  constraint firm_profile_uf check (uf is null or uf ~ '^[A-Z]{2}$'),
  constraint firm_profile_text check (
    (street is null or char_length(street) between 2 and 160)
    and (number is null or char_length(number) between 1 and 20)
    and (complement is null or char_length(complement) between 1 and 80)
    and (district is null or char_length(district) between 2 and 80)
    and (city is null or char_length(city) between 2 and 80)
  ),
  constraint firm_profile_email check (email is null or (char_length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  constraint firm_profile_society check (
    (society_uf is null) = (society_number is null)
    and (society_uf is null or society_uf ~ '^[A-Z]{2}$')
    and (society_number is null or society_number ~ '^[0-9]{1,10}$')
  )
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.person_settings', 'exempt', null, null,
    'A person''s own settings have no firm on their row and are read only by their own pages, on each load.'),
  ('core.bar_registrations', 'exempt', null, null,
    'A registration has no firm on its row: the commands that change one move the team''s mark of the person''s firm.'),
  ('core.firm_profile', 'marks', 'configuracao', 'org_id', null);
