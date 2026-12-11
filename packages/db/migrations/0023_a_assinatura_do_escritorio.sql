-- 0023 · a assinatura do escritorio · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- OneJur's own subscription (docs/PLANO.md F1; parity ID-047 to ID-053; D6): a firm's recurring subscription in reais
-- at the provider (@onejur/billing), mirrored here. What the firm may is still core.firm_entitlements (0015), written
-- again by private.billing_settle from the subscription that governs, else the operator's courtesy, else the floor.

-- A plan may also have a yearly price; installments on a card wait for a yearly plan (D6) and for its price (D7).
alter table billing.plans add column yearly_cents integer;
alter table billing.plans add constraint plans_yearly check (yearly_cents is null or yearly_cents > 0);

-- Who pays, as the provider needs it (ID-049): the firm's name, CPF or CNPJ, e-mail, and optionally the postal code,
-- the number and a mobile. The provider's customer is kept once made, for that provider; a new document forgets it.
create table billing.billing_profiles (
  org_id uuid primary key references core.firms (id) on delete cascade,
  name text not null,
  document text not null,
  email text not null,
  postal_code text,
  address_number text,
  phone text,
  provider text,
  provider_customer_id text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint billing_profiles_name check (char_length(btrim(name)) between 2 and 120),
  constraint billing_profiles_document check (document ~ '^([0-9]{11}|[0-9]{14})$'),
  constraint billing_profiles_email check (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint billing_profiles_postal_code check (postal_code is null or postal_code ~ '^[0-9]{8}$'),
  constraint billing_profiles_number check (address_number is null or char_length(btrim(address_number)) between 1 and 20),
  constraint billing_profiles_phone check (phone is null or phone ~ '^[0-9]{10,11}$'),
  constraint billing_profiles_provider check (provider is null or provider in ('asaas', 'fake')),
  constraint billing_profiles_customer check ((provider is null) = (provider_customer_id is null))
);

-- A subscription, from the checkout on (at the provider it is born when the checkout starts, ID-053):
--   checkout   started, its first charge not paid yet; abandoned at checkout_expires_at;
--   active     paid; paid_through is the day the next cycle starts, which is also its charge's due day;
--   past_due   a charge failed: the plan stays until grace_until;
--   canceled   ended (the firm's cancellation at the end of the paid time, or ended at the provider): the plan stays
--              while paid time is left;
--   abandoned  a checkout nobody paid.
-- cancel_at is the end the firm scheduled, the day its paid time ends; undone while the period runs.
create table billing.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  plan_key text not null references billing.plans (key),
  cycle text not null,
  method text not null,
  value_cents integer not null,
  status text not null default 'checkout',
  provider text not null,
  provider_subscription_id text,
  first_due date not null,
  paid_through date,
  grace_until timestamptz,
  cancel_at date,
  cancel_reason text,
  cancel_note text,
  checkout_expires_at timestamptz,
  started_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint subscriptions_cycle check (cycle in ('monthly', 'yearly')),
  constraint subscriptions_method check (method in ('pix', 'credit_card')),
  constraint subscriptions_value check (value_cents > 0),
  constraint subscriptions_status check (status in ('checkout', 'active', 'past_due', 'canceled', 'abandoned')),
  constraint subscriptions_provider check (provider in ('asaas', 'fake')),
  constraint subscriptions_provider_id check (provider_subscription_id is null or char_length(provider_subscription_id) between 1 and 100),
  constraint subscriptions_paid check (status in ('checkout', 'abandoned') or paid_through is not null),
  constraint subscriptions_checkout check ((status = 'checkout') = (checkout_expires_at is not null)),
  constraint subscriptions_cancel check (cancel_at is null or (status in ('active', 'canceled') and cancel_reason is not null)),
  constraint subscriptions_reason check (cancel_reason is null
    or cancel_reason in ('price', 'not_using', 'missing_feature', 'switching', 'closing', 'other')),
  constraint subscriptions_note check (cancel_note is null or char_length(cancel_note) <= 500),
  constraint subscriptions_ended check ((status in ('canceled', 'abandoned')) = (ended_at is not null))
);
create unique index subscriptions_provider_id on billing.subscriptions (provider, provider_subscription_id)
  where provider_subscription_id is not null;
-- One subscription in course per firm; an ended one may still hold paid time beside a new checkout.
create unique index subscriptions_one_live on billing.subscriptions (org_id)
  where status in ('checkout', 'active', 'past_due');
create index subscriptions_org on billing.subscriptions (org_id, created_at desc);

-- The provider's charges of a subscription, mirrored by its events and by the checkout (ID-055).
create table billing.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  subscription_id uuid not null references billing.subscriptions (id) on delete cascade,
  provider_charge_id text not null,
  value_cents integer not null,
  due_date date not null,
  status text not null,
  method text,
  paid_on date,
  invoice_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_charge check (char_length(provider_charge_id) between 1 and 100),
  constraint invoices_value check (value_cents >= 0),
  constraint invoices_status check (status in ('pending', 'paid', 'overdue', 'refunded', 'chargeback')),
  constraint invoices_method check (method is null or method in ('pix', 'credit_card')),
  constraint invoices_paid check (status <> 'paid' or paid_on is not null),
  constraint invoices_url check (invoice_url is null or (char_length(invoice_url) <= 500 and invoice_url ~ '^https://')),
  constraint invoices_once unique (subscription_id, provider_charge_id)
);
create index invoices_org on billing.invoices (org_id, due_date desc);

-- The provider's events, kept once by their id before anything acts on them (ID-050): the webhook writes here and
-- enqueues billing.event in the same transaction. Only the event as OneJur reads it is kept (@onejur/billing's
-- BillingEvent: ids, values and days), never the provider's whole body.
create table billing.webhook_inbox (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,
  event text not null,
  kind text not null,
  data jsonb not null,
  received_at timestamptz not null default now(),
  done_at timestamptz,
  outcome text,
  constraint webhook_inbox_provider check (provider in ('asaas', 'fake')),
  constraint webhook_inbox_event_id check (char_length(event_id) between 1 and 200),
  constraint webhook_inbox_event check (event ~ '^[A-Z_]{1,80}$'),
  constraint webhook_inbox_kind check (kind in ('paid', 'failed', 'reverted', 'canceled', 'ignored')),
  constraint webhook_inbox_data check (jsonb_typeof(data) = 'object'),
  constraint webhook_inbox_once unique (provider, event_id)
);

-- The operator's courtesy (ID-056): a plan given to a firm with no subscription at the provider, until a day or with
-- no end, with the note of why.
create table billing.courtesies (
  org_id uuid primary key references core.firms (id) on delete cascade,
  plan_key text not null references billing.plans (key),
  until timestamptz,
  note text not null,
  given_by uuid,
  given_at timestamptz not null default now(),
  constraint courtesies_note check (char_length(btrim(note)) between 8 and 500)
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('billing.billing_profiles', 'marks', 'cobranca', 'org_id', null),
  ('billing.subscriptions', 'marks', 'cobranca', 'org_id', null),
  ('billing.invoices', 'marks', 'cobranca', 'org_id', null),
  ('billing.courtesies', 'marks', 'cobranca', 'org_id', null),
  ('billing.webhook_inbox', 'exempt', null, null, 'the provider''s events, read by the worker alone; what they change moves the firm''s marks');
