-- 0142 · resultados_por_canal · onejur-f12 · 2026-12-16
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The Results by channel (docs/PLANO.md F12; parity MK-036 to MK-038, FI-084, MK-065): what each channel brought the
-- firm in fees and what each case it closed cost, for who reads the books.
--
--   cases.cases.channel     the one channel a case came by (MK-A13), in the Funil's vocabulary: the origin of the first
--                           card of the Funil that became the case (private.funnel_card_ended), else what the case's
--                           own origin says (an ad, an agency; private.case_channel_default), else none ("Sem origem").
--   ref.marketing_vendors   who sells ads, a domain, a host or a site, read by whole words of who charged and of the
--                           bill's description, the longest first, never "meta" alone (a word of Portuguese). Data:
--                           seeds/mkt/resultados.sql.
--   mkt.cost_channels       the channel of one cost of marketing (a bill to pay, or an entry no bill explains, in the
--                           category Marketing of the chart): what OneJur proposed (the channel a person gave before to
--                           the same payee, the vendors' list, or the AI with its reason; after three readings that
--                           said nothing, a person chooses, told why) and the channel a person confirmed, the only one
--                           that counts. Anúncio, Procura direta or Geral: a referral and a client who came back never
--                           take a cost (Estatuto da Advocacia, art. 34, IV). A row exists once OneJur proposed or tried,
--                           or a person chose: the costs that still wait are read from the books.

alter table cases.cases add column channel text;
alter table cases.cases add constraint cases_channel check (
  channel is null or channel in ('returning_client', 'agency', 'ads', 'site', 'referral', 'organic', 'other'));

-- The cases the firms already have: the first card that became each, else what its origin says.
update cases.cases c
set channel = coalesce(
  (select f.origin from mkt.funnel_cards f where f.case_id = c.id order by f.created_at, f.id limit 1),
  case c.origin when 'ads' then 'ads' when 'agency' then 'agency' end)
where c.channel is null
  and (c.origin in ('ads', 'agency') or exists (select 1 from mkt.funnel_cards f where f.case_id = c.id));

-- The cases a firm opened in a period, by the day they opened.
create index cases_opened on cases.cases (org_id, opened_at);

create table ref.marketing_vendors (
  pattern text primary key,
  name text not null,
  channel text not null,
  constraint marketing_vendors_pattern check (
    pattern ~ '^[a-z0-9]+( [a-z0-9]+)*$' and char_length(pattern) <= 60 and pattern <> 'meta'),
  constraint marketing_vendors_name check (char_length(btrim(name)) between 2 and 60 and name !~ '[[:cntrl:]]'),
  constraint marketing_vendors_channel check (channel in ('ads', 'organic', 'general'))
);

create table mkt.cost_channels (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  bill_id uuid,
  entry_id uuid,
  -- OneJur's proposal: the channel, how it came (history, vendor, ai), its reason (the vendor's name, or the AI's
  -- sentence; a proposal by history keeps none: the payee is the cost's own) and when.
  proposed_channel text,
  proposed_by text,
  proposed_reason text,
  proposed_at timestamptz,
  -- The AI's readings that gave nothing it could use (up to three), when it was last asked, and when OneJur left the
  -- choice to a person.
  ai_tries smallint not null default 0,
  ai_asked_at timestamptz,
  ai_failed_at timestamptz,
  -- A person's word, the only one that counts.
  channel text,
  confirmed_by uuid references core.profiles (id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (bill_id, org_id) references fin.bills (id, org_id) on delete cascade,
  foreign key (entry_id, org_id) references fin.entries (id, org_id) on delete cascade,
  constraint cost_channels_one check ((bill_id is null) <> (entry_id is null)),
  constraint cost_channels_proposal check (
    (proposed_channel is null) = (proposed_by is null) and (proposed_channel is null) = (proposed_at is null)
    and (proposed_channel is null or proposed_channel in ('ads', 'organic', 'general'))
    and (proposed_by is null or proposed_by in ('history', 'vendor', 'ai'))
    and (proposed_reason is null
         or (proposed_channel is not null and char_length(proposed_reason) between 1 and 300
             and proposed_reason !~ '[[:cntrl:]]'))),
  constraint cost_channels_tries check (
    ai_tries between 0 and 3 and (ai_failed_at is null or (ai_tries = 3 and proposed_channel is null))),
  constraint cost_channels_confirmed check (
    (channel is null) = (confirmed_at is null) and (channel is null or channel in ('ads', 'organic', 'general'))
    and (confirmed_by is null or channel is not null))
);
create unique index cost_channels_bill on mkt.cost_channels (bill_id) where bill_id is not null;
create unique index cost_channels_entry on mkt.cost_channels (entry_id) where entry_id is not null;
create index cost_channels_org on mkt.cost_channels (org_id, confirmed_at);
create index cost_channels_confirmed_by on mkt.cost_channels (confirmed_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.marketing_vendors', 'reference', null, null, null, null, null, false),
  ('mkt.cost_channels', 'marks', 'financeiro', 'org_id', null, null, null, false);
