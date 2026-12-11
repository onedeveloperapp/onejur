-- 0024 · os cupons da assinatura · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The coupons of OneJur's own subscription (D6; parity ID-049, ID-050, ID-056): the operator writes them; who manages a
-- firm types one at the checkout. A coupon takes a percent or an amount off the price of the plan's cycle, on the plans
-- it names (none: every plan), for the first charges it says (none: every charge), until a day, up to a number of uses.
-- A use is a subscription that took it and was not abandoned, so a checkout given up frees its use (counted, never kept
-- as a counter). The code is the key, in capitals, and never changes; a coupon is switched off, never deleted, so the
-- subscriptions that took it keep their history.
create table billing.coupons (
  code text primary key,
  percent integer,
  amount_cents integer,
  plans text[],
  charges integer,
  max_uses integer,
  valid_until timestamptz,
  active boolean not null default true,
  note text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_code check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  constraint coupons_discount check ((percent is null) <> (amount_cents is null)),
  constraint coupons_percent check (percent is null or percent between 1 and 99),
  constraint coupons_amount check (amount_cents is null or amount_cents > 0),
  constraint coupons_plans check (plans is null or cardinality(plans) between 1 and 50),
  constraint coupons_charges check (charges is null or charges between 1 and 60),
  constraint coupons_uses check (max_uses is null or max_uses between 1 and 100000),
  constraint coupons_note check (char_length(btrim(note)) between 8 and 500)
);

-- What a subscription took of a coupon: the code, the price of the plan without it (list_cents; value_cents is what is
-- charged), the number of charges it holds for (null: every one) and when the discount ended (the charges were paid,
-- or the plan changed, which drops it: a known limit, ID-A03). After the end value_cents is the list price again.
alter table billing.subscriptions
  add column coupon_code text references billing.coupons (code),
  add column list_cents integer,
  add column coupon_charges integer,
  add column coupon_ended_at timestamptz,
  add constraint subscriptions_coupon check ((coupon_code is null) = (list_cents is null)),
  add constraint subscriptions_list check (list_cents is null or list_cents >= value_cents),
  add constraint subscriptions_coupon_charges check (coupon_charges is null or (coupon_code is not null and coupon_charges >= 1)),
  add constraint subscriptions_coupon_end check (coupon_ended_at is null or coupon_code is not null);
create index subscriptions_coupon on billing.subscriptions (coupon_code) where coupon_code is not null;

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('billing.coupons', 'reference', null, null, null);
