-- 0123 · os livros do escritorio · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The firm's books (docs/PLANO.md F10; docs/paridade/financeiro.md): every table of the schema fin, made at once so
-- each part of the phase adds its commands, reads and screens over the same rows. The line of the money holds in the
-- shape of the tables themselves: OneJur records, reads, calculates, prepares and warns; nothing here holds, moves,
-- splits or pays money, and no column keeps a bank credential (a number's last digits at most; the test of F10).
--
--   ref.finance_chart   the platform's provisional chart of accounts (D21: an accountant reviews it before the first
--                       real firm opens its books), copied into the firm's categories when the books open.
--   fin.access          the level each person of the firm reads the books at (FI-001); with no row, "costs".
--   fin.firm_settings   the books' typed settings: the first day (opened), the path of the money a court releases,
--                       how the client pays the firm (the Pix and the link the reminder writes), the accountant.
--   fin.categories      the firm's chart, copied at the opening, its own lines added; archived, never deleted.
--   fin.cost_centers    one per area of the firm at the opening, the module's only with the module (FI-A02).
--   fin.accounts        bank, cash, card, receiving account, custody of clients' money: the last digits, never more.
--   fin.account_state   each account's balance, what waits of its statement, its last day and the gap with the bank,
--                       written by the commands and checked at night (fin.reconcile).
--   fin.entries         what came in and went out, in cents with its sign, by a person or by OneJur; cancelled with
--                       why, never deleted; who and what it was of forgotten after the years the law keeps it.
--   fin.statements      a statement imported (read in the browser: OFX, CSV, a spreadsheet; or a PDF read by the AI).
--   fin.statement_lines its lines, each decided by the rule (conciliacao-v1) with its version, by the AI's reading,
--                       or by a person.
--   fin.rules           the firm's own words that decide a line.
--   fin.series          a movement OneJur saw every month, which writes the next bill (serie-v1).
--   fin.bills           what the firm has to pay or to receive; a bill another part of OneJur writes carries the key of
--                       what wrote it (origin_key: a case's fees, an act, an alvará's success, a split, a cost, a line of
--                       an import), so it is written once.
--   fin.bill_payments   each payment of a bill, its fine and interest apart.
--   fin.client_papers   the receipt and the statement of account a client gets, issued as the firm's documents.
--   fin.closings        a month closed, by a person or by OneJur on the 25th.
--   fin.invoices        an invoice the firm issued for fees received (OneJur never issues one).
--   fin.budgets         what each category should give in a month.
--   fin.fee_terms       how the firm charges, by area and kind of case for every firm, the module's only by its
--                       contract (FI-A01).
--   fin.case_finance    one row per case: its fees, whether OneJur wrote its bills, the path of its money.
--   fin.case_costs      what a case cost and who owes it back: read by anybody of the firm, as the case.
--   fin.fee_splits      a share of a case's fees owed to another lawyer or law firm (art. 34 of the Estatuto).
--   fin.releases        money a court released (an alvará received), and its split.
--   fin.shares          each claimant's part of a release: fees, costs, held and payable add up to the gross.
--   fin.client_accounts where a client receives their part: always their own CPF.
create schema if not exists fin;

-- ---------- The platform's chart ----------
create table ref.finance_chart (
  code text primary key,
  kind text not null,
  name text not null,
  dre_line text not null,
  dfc_line text not null,
  position int not null,
  constraint finance_chart_code check (code ~ '^[a-z]+([.][a-z]+)?$'),
  constraint finance_chart_kind check (kind in ('income', 'expense', 'client_money', 'partner_in', 'partner_out', 'transfer')),
  constraint finance_chart_name check (char_length(name) between 2 and 80),
  constraint finance_chart_dre check (dre_line in ('receita', 'deducao', 'custo', 'despesa', 'financeiro', 'fora')),
  constraint finance_chart_dfc check (dfc_line in ('operacional', 'investimento', 'financiamento', 'fora'))
);

insert into ref.finance_chart (code, kind, name, dre_line, dfc_line, position) values
  ('receita.contratuais', 'income', 'Honorários contratuais', 'receita', 'operacional', 10),
  ('receita.exito', 'income', 'Honorários de êxito', 'receita', 'operacional', 11),
  ('receita.sucumbencia', 'income', 'Honorários de sucumbência', 'receita', 'operacional', 12),
  ('receita.reembolso', 'income', 'Reembolso de custas pelo cliente', 'receita', 'operacional', 13),
  ('receita.rendimentos', 'income', 'Rendimentos de aplicação', 'financeiro', 'operacional', 14),
  ('receita.outras', 'income', 'Outras receitas', 'receita', 'operacional', 19),
  ('despesa.tributos', 'expense', 'Tributos sobre a receita (ISS, Simples)', 'deducao', 'operacional', 20),
  ('despesa.custas', 'expense', 'Custas e despesas dos processos', 'custo', 'operacional', 21),
  ('despesa.pessoal', 'expense', 'Salários e encargos', 'despesa', 'operacional', 22),
  ('despesa.aluguel', 'expense', 'Aluguel e condomínio', 'despesa', 'operacional', 23),
  ('despesa.utilidades', 'expense', 'Energia, água e internet', 'despesa', 'operacional', 24),
  ('despesa.software', 'expense', 'Software e assinaturas', 'despesa', 'operacional', 25),
  ('despesa.marketing', 'expense', 'Marketing', 'despesa', 'operacional', 26),
  ('despesa.contabilidade', 'expense', 'Contabilidade', 'despesa', 'operacional', 27),
  ('despesa.material', 'expense', 'Material e escritório', 'despesa', 'operacional', 28),
  ('despesa.deslocamentos', 'expense', 'Deslocamentos', 'despesa', 'operacional', 29),
  ('despesa.financeiras', 'expense', 'Tarifas bancárias e juros', 'financeiro', 'operacional', 30),
  ('despesa.equipamentos', 'expense', 'Equipamentos', 'despesa', 'investimento', 31),
  ('despesa.parceiros', 'expense', 'Honorários de advogados parceiros', 'custo', 'operacional', 32),
  ('despesa.outras', 'expense', 'Outras despesas', 'despesa', 'operacional', 39),
  ('cliente.recebido', 'client_money', 'Dinheiro de cliente recebido', 'fora', 'fora', 40),
  ('cliente.repassado', 'client_money', 'Dinheiro de cliente repassado', 'fora', 'fora', 41),
  ('socio.aporte', 'partner_in', 'Aporte de capital', 'fora', 'financiamento', 50),
  ('socio.emprestimo', 'partner_in', 'Empréstimo de sócio', 'fora', 'financiamento', 51),
  ('socio.prolabore', 'partner_out', 'Pró-labore', 'despesa', 'operacional', 52),
  ('socio.lucros', 'partner_out', 'Distribuição de lucros', 'fora', 'financiamento', 53),
  ('transferencia', 'transfer', 'Transferência entre contas', 'fora', 'fora', 60);

-- ---------- Who reads the books ----------
create table fin.access (
  org_id uuid not null references core.firms (id) on delete cascade,
  user_id uuid not null references core.profiles (id) on delete cascade,
  level text not null,
  granted_by uuid references core.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (org_id, user_id),
  constraint access_level check (level in ('none', 'costs', 'view', 'operate', 'configure'))
);
create index access_user on fin.access (user_id);
create index access_granted_by on fin.access (granted_by);

create table fin.firm_settings (
  org_id uuid primary key references core.firms (id) on delete cascade,
  opened_on date,
  opened_at timestamptz,
  opened_by uuid references core.profiles (id) on delete set null,
  money_path text not null default 'firm',
  money_path_by uuid references core.profiles (id) on delete set null,
  pix_kind text,
  pix_key text,
  beneficiary text,
  pay_link text,
  payment_by uuid references core.profiles (id) on delete set null,
  payment_at timestamptz,
  accountant_name text,
  accountant_email text,
  accountant_office text,
  accountant_crc text,
  accountant_by uuid references core.profiles (id) on delete set null,
  accountant_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint firm_settings_opened check ((opened_on is null) = (opened_at is null)),
  constraint firm_settings_money_path check (money_path in ('firm', 'direct')),
  constraint firm_settings_pix check (
    (pix_kind is null) = (pix_key is null)
    and (pix_kind is null or pix_kind in ('cnpj', 'cpf', 'email', 'phone', 'random'))
    and (pix_key is null or char_length(pix_key) between 4 and 120)),
  constraint firm_settings_beneficiary check (beneficiary is null or char_length(btrim(beneficiary)) between 2 and 120),
  constraint firm_settings_pay_link check (pay_link is null or pay_link ~ '^https://[^\s]{4,300}$'),
  constraint firm_settings_accountant check (
    (accountant_name is null) = (accountant_email is null)
    and (accountant_name is null or char_length(btrim(accountant_name)) between 2 and 120)
    and (accountant_email is null
         or (accountant_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(accountant_email) <= 254))
    and (accountant_office is null or char_length(btrim(accountant_office)) between 2 and 120)
    and (accountant_crc is null or accountant_crc ~ '^[A-Z]{2}-?[0-9]{3,8}(/[A-Z0-9]{1,3})?$'))
);
create index firm_settings_opened_by on fin.firm_settings (opened_by);
create index firm_settings_money_path_by on fin.firm_settings (money_path_by);
create index firm_settings_payment_by on fin.firm_settings (payment_by);
create index firm_settings_accountant_by on fin.firm_settings (accountant_by);

-- ---------- The firm's registers ----------
create table fin.categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null,
  name text not null,
  code text,
  dre_line text,
  dfc_line text,
  position int not null default 100,
  archived_at timestamptz,
  archived_reason text,
  archived_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint categories_kind check (kind in ('income', 'expense', 'client_money', 'partner_in', 'partner_out', 'transfer')),
  constraint categories_name check (char_length(btrim(name)) between 2 and 80),
  constraint categories_code check (code is null or code ~ '^[a-z]+([.][a-z]+)?$'),
  constraint categories_dre check (dre_line is null or dre_line in ('receita', 'deducao', 'custo', 'despesa', 'financeiro', 'fora')),
  constraint categories_dfc check (dfc_line is null or dfc_line in ('operacional', 'investimento', 'financiamento', 'fora')),
  constraint categories_archived check (
    (archived_at is null) = (archived_reason is null)
    and (archived_reason is null or char_length(btrim(archived_reason)) between 3 and 300))
);
create unique index categories_code_once on fin.categories (org_id, code) where code is not null;
create index categories_org on fin.categories (org_id, kind, position);
create index categories_archived_by on fin.categories (archived_by);

create table fin.cost_centers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  name text not null,
  area_id uuid references core.firm_areas (id) on delete set null,
  module_key text references ref.modules (key),
  archived_at timestamptz,
  archived_reason text,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  constraint cost_centers_name check (char_length(btrim(name)) between 2 and 80),
  constraint cost_centers_archived check (
    (archived_at is null) = (archived_reason is null)
    and (archived_reason is null or char_length(btrim(archived_reason)) between 3 and 300))
);
create unique index cost_centers_area_once on fin.cost_centers (org_id, area_id) where area_id is not null;
create index cost_centers_org on fin.cost_centers (org_id);
create index cost_centers_area on fin.cost_centers (area_id);
create index cost_centers_module on fin.cost_centers (module_key);

create table fin.accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null,
  name text not null,
  institution text,
  number_tail text,
  opening_cents bigint not null default 0,
  closing_day int,
  due_day int,
  archived_at timestamptz,
  archived_reason text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  constraint accounts_kind check (kind in ('bank', 'cash', 'card', 'receiving', 'custody')),
  constraint accounts_name check (char_length(btrim(name)) between 2 and 80),
  constraint accounts_institution check (institution is null or char_length(btrim(institution)) between 2 and 80),
  constraint accounts_tail check (number_tail is null or number_tail ~ '^[0-9A-Za-z-]{1,8}$'),
  constraint accounts_days check (
    (closing_day is null or closing_day between 1 and 31) and (due_day is null or due_day between 1 and 31)
    and ((kind = 'card') = (closing_day is not null and due_day is not null))),
  constraint accounts_opening check (opening_cents between -100000000000000 and 100000000000000),
  constraint accounts_archived check (
    (archived_at is null) = (archived_reason is null)
    and (archived_reason is null or char_length(btrim(archived_reason)) between 3 and 300))
);
create index accounts_org on fin.accounts (org_id);
create index accounts_created_by on fin.accounts (created_by);

create table fin.account_state (
  account_id uuid primary key,
  org_id uuid not null,
  balance_cents bigint not null default 0,
  client_money_cents bigint not null default 0,
  lines_waiting int not null default 0,
  last_statement_on date,
  bank_balance_cents bigint,
  bank_balance_on date,
  gap_cents bigint,
  updated_at timestamptz not null default now(),
  foreign key (account_id, org_id) references fin.accounts (id, org_id) on delete cascade,
  constraint account_state_waiting check (lines_waiting >= 0),
  constraint account_state_bank check ((bank_balance_cents is null) = (bank_balance_on is null))
);
create index account_state_org on fin.account_state (org_id);

-- ---------- Statements and the firm's rules ----------
create table fin.statements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  account_id uuid not null,
  file_name text not null,
  file_sha256 text not null,
  format text not null,
  file_id uuid,
  starts_on date,
  ends_on date,
  bank_balance_cents bigint,
  bank_balance_on date,
  balance_gap_cents bigint,
  lines_new int not null default 0,
  lines_known int not null default 0,
  lines_repeated int not null default 0,
  status text not null default 'open',
  ai_asked_at timestamptz,
  imported_by uuid references core.profiles (id) on delete set null,
  imported_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references core.profiles (id) on delete set null,
  removed_reason text,
  unique (id, org_id),
  foreign key (account_id, org_id) references fin.accounts (id, org_id) on delete restrict,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete set null (file_id),
  constraint statements_format check (format in ('ofx', 'csv', 'xlsx', 'pdf')),
  constraint statements_sha check (file_sha256 ~ '^[0-9a-f]{64}$'),
  constraint statements_name check (char_length(file_name) between 1 and 200),
  constraint statements_status check (status in ('open', 'done', 'removed')),
  constraint statements_counts check (lines_new >= 0 and lines_known >= 0 and lines_repeated >= 0),
  constraint statements_removed check (
    (status = 'removed') = (removed_at is not null)
    and (removed_reason is null or char_length(btrim(removed_reason)) between 3 and 300))
);
create unique index statements_file_once on fin.statements (account_id, file_sha256) where status <> 'removed';
create index statements_org on fin.statements (org_id, imported_at desc);
create index statements_account on fin.statements (account_id);
create index statements_file on fin.statements (file_id);
create index statements_imported_by on fin.statements (imported_by);
create index statements_removed_by on fin.statements (removed_by);

create table fin.rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  words text not null,
  direction text not null,
  kind text not null,
  category_id uuid,
  cost_center_id uuid,
  counterparty text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (category_id, org_id) references fin.categories (id, org_id) on delete cascade,
  foreign key (cost_center_id, org_id) references fin.cost_centers (id, org_id) on delete set null (cost_center_id),
  constraint rules_words check (char_length(btrim(words)) between 3 and 80),
  constraint rules_direction check (direction in ('in', 'out')),
  constraint rules_kind check (kind in ('income', 'expense', 'client_money', 'partner', 'nothing')),
  constraint rules_category check ((kind = 'nothing') = (category_id is null)),
  constraint rules_counterparty check (counterparty is null or char_length(btrim(counterparty)) between 1 and 120)
);
create unique index rules_words_once on fin.rules (org_id, direction, lower(words));
create index rules_category on fin.rules (category_id);
create index rules_cost_center on fin.rules (cost_center_id);
create index rules_created_by on fin.rules (created_by);

-- ---------- Bills and their series ----------
create table fin.series (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  direction text not null,
  match_key text not null,
  counterparty text,
  category_id uuid,
  cents bigint not null,
  day int not null,
  status text not null default 'active',
  rule text not null,
  last_due_on date,
  created_at timestamptz not null default now(),
  stopped_at timestamptz,
  stopped_by uuid references core.profiles (id) on delete set null,
  stopped_reason text,
  unique (id, org_id),
  unique (org_id, direction, match_key),
  foreign key (category_id, org_id) references fin.categories (id, org_id) on delete set null (category_id),
  constraint series_direction check (direction in ('pay', 'receive')),
  constraint series_status check (status in ('active', 'stopped')),
  constraint series_cents check (cents > 0),
  constraint series_day check (day between 1 and 28),
  constraint series_key check (char_length(match_key) between 3 and 200),
  constraint series_counterparty check (counterparty is null or char_length(btrim(counterparty)) between 1 and 120),
  constraint series_stop check (
    (status = 'stopped') = (stopped_at is not null)
    and (stopped_reason is null or char_length(btrim(stopped_reason)) between 3 and 300))
);
create index series_category on fin.series (category_id);
create index series_stopped_by on fin.series (stopped_by);

create table fin.bills (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  direction text not null,
  status text not null default 'open',
  counterparty text,
  description text,
  category_id uuid,
  cost_center_id uuid,
  case_id uuid,
  person_id uuid,
  cents bigint not null,
  due_on date not null,
  competence_on date not null,
  typed_line text,
  barcode text,
  file_id uuid,
  series_id uuid,
  series_index int,
  series_total int,
  renegotiated_from uuid references fin.bills (id) on delete set null,
  import_id uuid,
  origin_key text,
  fact_id uuid,
  paid_cents bigint not null default 0,
  paid_on date,
  pay_link text,
  remind_next_at timestamptz,
  remind_off_at timestamptz,
  remind_off_reason text,
  remind_off_by uuid references core.profiles (id) on delete set null,
  source text not null default 'manual',
  by_one boolean not null default false,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references core.profiles (id) on delete set null,
  closed_reason text,
  unique (id, org_id),
  foreign key (category_id, org_id) references fin.categories (id, org_id) on delete restrict,
  foreign key (cost_center_id, org_id) references fin.cost_centers (id, org_id) on delete set null (cost_center_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete set null (case_id),
  foreign key (person_id, org_id) references core.people (id, org_id) on delete set null (person_id),
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  foreign key (series_id, org_id) references fin.series (id, org_id) on delete set null (series_id),
  foreign key (import_id, org_id) references ops.import_batches (id, org_id) on delete set null (import_id),
  foreign key (fact_id, org_id) references lawsuits.facts (id, org_id) on delete set null (fact_id),
  constraint bills_direction check (direction in ('pay', 'receive')),
  constraint bills_status check (status in ('open', 'paid', 'cancelled', 'renegotiated', 'written_off')),
  constraint bills_cents check (cents > 0 and cents < 100000000000000 and paid_cents >= 0),
  constraint bills_line check (
    (typed_line is null or typed_line ~ '^[0-9]{47,48}$') and (barcode is null or barcode ~ '^[0-9]{44}$')),
  constraint bills_text check (
    (counterparty is null or char_length(btrim(counterparty)) between 1 and 120)
    and (description is null or char_length(btrim(description)) between 1 and 300)),
  constraint bills_source check (
    source in ('manual', 'series', 'renegotiation', 'fees', 'success', 'cost', 'import', 'act', 'split', 'payroll')),
  constraint bills_origin check (origin_key is null or origin_key ~ '^[a-z]+:[A-Za-z0-9:._-]{1,160}$'),
  constraint bills_series check ((series_index is null) = (series_total is null)
    and (series_index is null or (series_index between 1 and series_total and series_total between 1 and 120))),
  constraint bills_pay_link check (pay_link is null or pay_link ~ '^https://[^\s]{4,300}$'),
  constraint bills_remind_off check (
    (remind_off_at is null) = (remind_off_reason is null)
    and (remind_off_reason is null or char_length(btrim(remind_off_reason)) between 3 and 300)),
  constraint bills_closed check (
    (status in ('cancelled', 'renegotiated', 'written_off')) = (closed_reason is not null)
    and (closed_reason is null or char_length(btrim(closed_reason)) between 3 and 300)),
  constraint bills_paid check (status <> 'paid' or (paid_on is not null and paid_cents > 0))
);
create unique index bills_origin_once on fin.bills (org_id, origin_key) where origin_key is not null;
create index bills_open_due on fin.bills (org_id, direction, due_on) where status = 'open';
create index bills_org on fin.bills (org_id, created_at desc);
create index bills_category on fin.bills (category_id);
create index bills_cost_center on fin.bills (cost_center_id);
create index bills_case on fin.bills (case_id);
create index bills_person on fin.bills (person_id);
create index bills_file on fin.bills (file_id);
create index bills_series on fin.bills (series_id);
create index bills_renegotiated_from on fin.bills (renegotiated_from);
create index bills_import on fin.bills (import_id);
create index bills_fact on fin.bills (fact_id);
create index bills_remind on fin.bills (remind_next_at) where remind_next_at is not null;
create index bills_remind_off_by on fin.bills (remind_off_by);
create index bills_created_by on fin.bills (created_by);
create index bills_closed_by on fin.bills (closed_by);

-- ---------- Entries ----------
create table fin.entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  account_id uuid not null,
  kind text not null,
  cents bigint not null,
  category_id uuid,
  cost_center_id uuid,
  counterparty text,
  description text,
  case_id uuid,
  occurred_on date not null,
  competence_on date not null,
  transfer_id uuid,
  statement_line_id uuid,
  file_id uuid,
  source text not null default 'manual',
  by_one boolean not null default false,
  work_id bigint references ops.work_ledger (id) on delete set null,
  apart_at timestamptz,
  apart_by uuid references core.profiles (id) on delete set null,
  deidentified_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references core.profiles (id) on delete set null,
  cancelled_reason text,
  unique (id, org_id),
  foreign key (account_id, org_id) references fin.accounts (id, org_id) on delete restrict,
  foreign key (category_id, org_id) references fin.categories (id, org_id) on delete restrict,
  foreign key (cost_center_id, org_id) references fin.cost_centers (id, org_id) on delete set null (cost_center_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete set null (case_id),
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  constraint entries_kind check (kind in ('income', 'expense', 'client_money', 'partner', 'transfer')),
  constraint entries_cents check (cents <> 0 and abs(cents) < 100000000000000),
  constraint entries_way check (
    (kind = 'income' and cents > 0) or (kind = 'expense' and cents < 0) or kind in ('client_money', 'partner', 'transfer')),
  constraint entries_transfer check ((kind = 'transfer') = (transfer_id is not null)),
  constraint entries_category check (kind = 'transfer' or category_id is not null),
  constraint entries_source check (source in ('manual', 'one')),
  constraint entries_by_one check (by_one = (source = 'one')),
  constraint entries_text check (
    (counterparty is null or char_length(btrim(counterparty)) between 1 and 120)
    and (description is null or char_length(btrim(description)) between 1 and 300)),
  constraint entries_apart check (apart_at is null or kind = 'client_money'),
  constraint entries_cancel check (
    (cancelled_at is null) = (cancelled_reason is null)
    and (cancelled_reason is null or char_length(btrim(cancelled_reason)) between 3 and 300))
);
create index entries_org_day on fin.entries (org_id, occurred_on desc, created_at desc);
create index entries_account on fin.entries (account_id, occurred_on);
create index entries_category on fin.entries (category_id);
create index entries_cost_center on fin.entries (cost_center_id);
create index entries_case on fin.entries (case_id);
create index entries_transfer on fin.entries (transfer_id) where transfer_id is not null;
create index entries_line on fin.entries (statement_line_id);
create index entries_file on fin.entries (file_id);
create index entries_work on fin.entries (work_id);
create index entries_competence on fin.entries (org_id, competence_on) where cancelled_at is null;
create index entries_apart_by on fin.entries (apart_by);
create index entries_created_by on fin.entries (created_by);
create index entries_cancelled_by on fin.entries (cancelled_by);
create index entries_keep on fin.entries (occurred_on) where deidentified_at is null;

create table fin.statement_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  account_id uuid not null,
  statement_id uuid not null,
  bank_id text,
  posted_on date not null,
  cents bigint not null,
  memo text not null default '',
  line_key text not null,
  state text not null default 'pending',
  entry_id uuid,
  repeat_of uuid references fin.statement_lines (id) on delete set null,
  decided_by uuid references core.profiles (id) on delete set null,
  decided_by_one boolean not null default false,
  decided_rule text,
  decided_at timestamptz,
  decided_work_id bigint references ops.work_ledger (id) on delete set null,
  ai_index int,
  ai_run_id uuid,
  ai_category_id uuid,
  ai_counterparty text,
  ai_sure boolean,
  ai_asked boolean not null default false,
  deidentified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (account_id, org_id) references fin.accounts (id, org_id) on delete restrict,
  foreign key (statement_id, org_id) references fin.statements (id, org_id) on delete cascade,
  foreign key (entry_id, org_id) references fin.entries (id, org_id) on delete set null (entry_id),
  foreign key (ai_category_id, org_id) references fin.categories (id, org_id) on delete set null (ai_category_id),
  constraint statement_lines_cents check (cents <> 0),
  constraint statement_lines_state check (state in ('pending', 'entered', 'matched', 'ignored')),
  constraint statement_lines_memo check (char_length(memo) <= 300),
  constraint statement_lines_bank check (bank_id is null or char_length(bank_id) between 1 and 120),
  constraint statement_lines_key check (char_length(line_key) between 3 and 400),
  constraint statement_lines_decided check ((state = 'pending') = (decided_at is null)),
  constraint statement_lines_rule check (decided_rule is null or decided_rule ~ '^[a-z]+-v[0-9]+(:[a-z_]+)?$'),
  constraint statement_lines_ai_counterparty check (ai_counterparty is null or char_length(ai_counterparty) <= 120)
);
create unique index statement_lines_once on fin.statement_lines (account_id, line_key);
create index statement_lines_statement on fin.statement_lines (statement_id);
create index statement_lines_pending on fin.statement_lines (org_id, posted_on) where state = 'pending';
create index statement_lines_entry on fin.statement_lines (entry_id);
create index statement_lines_repeat on fin.statement_lines (repeat_of);
create index statement_lines_decided_by on fin.statement_lines (decided_by);
create index statement_lines_work on fin.statement_lines (decided_work_id);
create index statement_lines_ai_category on fin.statement_lines (ai_category_id);
create index statement_lines_keep on fin.statement_lines (posted_on) where deidentified_at is null;

alter table fin.entries add constraint entries_line_fk
  foreign key (statement_line_id, org_id) references fin.statement_lines (id, org_id) on delete set null (statement_line_id);

create table fin.bill_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  bill_id uuid not null,
  entry_id uuid not null,
  paid_on date not null,
  base_cents bigint not null,
  extra_cents bigint not null default 0,
  discount_cents bigint not null default 0,
  fine_cents bigint not null default 0,
  interest_cents bigint not null default 0,
  split_by text,
  split_at timestamptz,
  by_one boolean not null default false,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  unique (id, org_id),
  foreign key (bill_id, org_id) references fin.bills (id, org_id) on delete cascade,
  foreign key (entry_id, org_id) references fin.entries (id, org_id) on delete restrict,
  constraint bill_payments_cents check (base_cents > 0 and extra_cents >= 0 and discount_cents >= 0),
  constraint bill_payments_split check (
    fine_cents >= 0 and interest_cents >= 0
    and ((fine_cents = 0 and interest_cents = 0 and split_by is null and split_at is null)
         or (fine_cents + interest_cents = extra_cents and extra_cents > 0 and split_by in ('person', 'contract')
             and split_at is not null)))
);
create index bill_payments_bill on fin.bill_payments (bill_id);
create index bill_payments_entry on fin.bill_payments (entry_id);
create index bill_payments_org on fin.bill_payments (org_id, paid_on);
create index bill_payments_created_by on fin.bill_payments (created_by);

-- ---------- Months, invoices and budgets ----------
create table fin.closings (
  org_id uuid not null references core.firms (id) on delete cascade,
  month date not null,
  closed_at timestamptz not null default now(),
  closed_by uuid references core.profiles (id) on delete set null,
  by_one boolean not null default false,
  rule text,
  reopened_at timestamptz,
  reopened_by uuid references core.profiles (id) on delete set null,
  reopen_reason text,
  primary key (org_id, month),
  constraint closings_month check (month = date_trunc('month', month)::date),
  constraint closings_by check (by_one = (rule is not null)),
  constraint closings_reopen check (
    (reopened_at is null) = (reopen_reason is null)
    and (reopen_reason is null or char_length(btrim(reopen_reason)) between 3 and 300))
);
create index closings_closed_by on fin.closings (closed_by);
create index closings_reopened_by on fin.closings (reopened_by);

create table fin.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  entry_id uuid not null,
  number text not null,
  issued_on date not null,
  cents bigint,
  taker text,
  verification_code text,
  file_id uuid,
  recorded_by uuid references core.profiles (id) on delete set null,
  recorded_at timestamptz not null default now(),
  unique (entry_id),
  foreign key (entry_id, org_id) references fin.entries (id, org_id) on delete restrict,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  constraint invoices_number check (char_length(btrim(number)) between 1 and 40),
  constraint invoices_cents check (cents is null or cents > 0),
  constraint invoices_taker check (taker is null or char_length(btrim(taker)) between 2 and 160),
  constraint invoices_code check (verification_code is null or char_length(btrim(verification_code)) between 2 and 80)
);
create index invoices_org on fin.invoices (org_id, issued_on desc);
create index invoices_file on fin.invoices (file_id);
create index invoices_recorded_by on fin.invoices (recorded_by);

create table fin.budgets (
  org_id uuid not null references core.firms (id) on delete cascade,
  month date not null,
  category_id uuid not null,
  cents bigint not null,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, month, category_id),
  foreign key (category_id, org_id) references fin.categories (id, org_id) on delete cascade,
  constraint budgets_month check (month = date_trunc('month', month)::date),
  constraint budgets_cents check (cents > 0 and cents < 1000000000000)
);
create index budgets_category on fin.budgets (category_id);
create index budgets_updated_by on fin.budgets (updated_by);

-- ---------- A case's fees and costs ----------
create table fin.fee_terms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  area_id uuid references core.firm_areas (id) on delete set null,
  case_type text,
  module_key text references ref.modules (key),
  incident text,
  entry_cents bigint not null default 0,
  installments int not null default 0,
  installment_cents bigint not null default 0,
  monthly_cents bigint not null default 0,
  monthly_months int not null default 0,
  success_percent numeric(5, 2) not null default 0,
  success_min_cents bigint not null default 0,
  settlement_percent numeric(5, 2),
  hearing_cents bigint not null default 0,
  appeal_cents bigint not null default 0,
  late_fine_percent numeric(5, 2) not null default 0,
  late_interest_percent numeric(5, 2) not null default 0,
  confirmed_by uuid references core.profiles (id) on delete set null,
  confirmed_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, org_id),
  constraint fee_terms_case_type check (case_type is null or char_length(case_type) between 1 and 80),
  constraint fee_terms_incident check (incident is null or (module_key is not null and incident ~ '^[a-z_]{2,40}$')),
  constraint fee_terms_values check (
    entry_cents >= 0 and installments between 0 and 60 and installment_cents >= 0
    and (installments = 0) = (installment_cents = 0)
    and monthly_cents >= 0 and monthly_months between 0 and 120 and (monthly_months = 0) = (monthly_cents = 0)
    and success_percent between 0 and 100 and success_min_cents >= 0
    and (settlement_percent is null or settlement_percent between 0 and 100)
    and hearing_cents >= 0 and appeal_cents >= 0
    and late_fine_percent between 0 and 20 and late_interest_percent between 0 and 10)
);
create unique index fee_terms_one_in_force on fin.fee_terms (
  org_id, coalesce(area_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(case_type, ''),
  coalesce(module_key, ''), coalesce(incident, '')) where archived_at is null;
create index fee_terms_area on fin.fee_terms (area_id);
create index fee_terms_module on fin.fee_terms (module_key);
create index fee_terms_confirmed_by on fin.fee_terms (confirmed_by);

create table fin.case_finance (
  case_id uuid primary key,
  org_id uuid not null,
  terms_id uuid references fin.fee_terms (id) on delete set null,
  fees_source text,
  entry_cents bigint not null default 0,
  installments int not null default 0,
  installment_cents bigint not null default 0,
  monthly_cents bigint not null default 0,
  monthly_months int not null default 0,
  success_percent numeric(5, 2) not null default 0,
  success_min_cents bigint not null default 0,
  settlement_percent numeric(5, 2),
  hearing_cents bigint not null default 0,
  appeal_cents bigint not null default 0,
  late_fine_percent numeric(5, 2) not null default 0,
  late_interest_percent numeric(5, 2) not null default 0,
  fees_set_by uuid references core.profiles (id) on delete set null,
  fees_set_at timestamptz,
  bills_at timestamptz,
  money_path text,
  money_path_by uuid references core.profiles (id) on delete set null,
  money_path_at timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint case_finance_source check (fees_source is null or fees_source in ('terms', 'person')),
  constraint case_finance_set check ((fees_source is null) = (fees_set_at is null)),
  constraint case_finance_values check (
    entry_cents >= 0 and installments between 0 and 60 and installment_cents >= 0
    and (installments = 0) = (installment_cents = 0)
    and monthly_cents >= 0 and monthly_months between 0 and 120 and (monthly_months = 0) = (monthly_cents = 0)
    and success_percent between 0 and 100 and success_min_cents >= 0
    and (settlement_percent is null or settlement_percent between 0 and 100)
    and hearing_cents >= 0 and appeal_cents >= 0
    and late_fine_percent between 0 and 20 and late_interest_percent between 0 and 10),
  constraint case_finance_money_path check (
    (money_path is null or money_path in ('firm', 'direct')) and ((money_path is null) = (money_path_at is null)))
);
create index case_finance_org on fin.case_finance (org_id);
create index case_finance_terms on fin.case_finance (terms_id);
create index case_finance_fees_set_by on fin.case_finance (fees_set_by);
create index case_finance_money_path_by on fin.case_finance (money_path_by);

create table fin.case_costs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  description text not null,
  cents bigint not null,
  spent_on date not null,
  paid_by text not null,
  owed_by text,
  file_id uuid,
  bill_id uuid,
  absorbed_at timestamptz,
  absorbed_by uuid references core.profiles (id) on delete set null,
  absorbed_reason text,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  foreign key (bill_id, org_id) references fin.bills (id, org_id) on delete set null (bill_id),
  constraint case_costs_cents check (cents > 0 and cents < 100000000000000),
  constraint case_costs_text check (char_length(btrim(description)) between 2 and 200),
  constraint case_costs_paid check (paid_by in ('firm', 'client')),
  constraint case_costs_owed check (owed_by is null or (paid_by = 'firm' and owed_by in ('client', 're'))),
  constraint case_costs_absorbed check (
    (absorbed_at is null) = (absorbed_reason is null)
    and (absorbed_reason is null or char_length(btrim(absorbed_reason)) between 3 and 300))
);
create index case_costs_case on fin.case_costs (case_id, org_id);
create index case_costs_org on fin.case_costs (org_id);
create index case_costs_file on fin.case_costs (file_id);
create index case_costs_bill on fin.case_costs (bill_id);
create index case_costs_absorbed_by on fin.case_costs (absorbed_by);
create index case_costs_created_by on fin.case_costs (created_by);

create table fin.fee_splits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  name text not null,
  document text not null,
  bar_registration text not null,
  percent numeric(5, 2) not null,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references core.profiles (id) on delete set null,
  ended_reason text,
  unique (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint fee_splits_name check (char_length(btrim(name)) between 3 and 120),
  constraint fee_splits_document check (document ~ '^([0-9]{11}|[0-9]{14})$'),
  constraint fee_splits_bar check (bar_registration ~ '^[A-Z]{2} [0-9]{1,7}[A-Z]?$'),
  constraint fee_splits_percent check (percent > 0 and percent < 100),
  constraint fee_splits_end check (
    (ended_at is null) = (ended_reason is null)
    and (ended_reason is null or char_length(btrim(ended_reason)) between 3 and 300))
);
create index fee_splits_case on fin.fee_splits (case_id, org_id);
create index fee_splits_org on fin.fee_splits (org_id);
create index fee_splits_created_by on fin.fee_splits (created_by);
create index fee_splits_ended_by on fin.fee_splits (ended_by);

-- ---------- The client's money ----------
-- The alvará a person registers as received (FI-090), kept on the court's fact: the lawsuits' command writes it and
-- enqueues the books' work (fin.release_received, fin.success_fee); the books never write a fact.
alter table lawsuits.facts
  add column received_on date,
  add column received_cents bigint,
  add column received_by uuid references core.profiles (id) on delete set null,
  add column received_at timestamptz,
  add constraint facts_received check (
    (received_on is null) = (received_cents is null) and (received_on is null) = (received_at is null)
    and (received_cents is null or (received_cents > 0 and kind = 'alvara')));
create index facts_received_by on lawsuits.facts (received_by);

create table fin.releases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  lawsuit_id uuid not null,
  fact_id uuid not null,
  path text not null,
  received_cents bigint not null,
  received_on date not null,
  received_by_one boolean not null default false,
  received_entry_id uuid,
  status text not null default 'pending',
  rule text,
  split_at timestamptz,
  entry_id uuid,
  kept_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  unique (fact_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (fact_id, org_id) references lawsuits.facts (id, org_id) on delete cascade,
  foreign key (received_entry_id, org_id) references fin.entries (id, org_id) on delete set null (received_entry_id),
  foreign key (entry_id, org_id) references fin.entries (id, org_id) on delete set null (entry_id),
  constraint releases_path check (path in ('firm', 'direct')),
  constraint releases_status check (status in ('pending', 'split')),
  constraint releases_cents check (received_cents > 0),
  constraint releases_split check ((status = 'split') = (split_at is not null) and (split_at is null) = (rule is null))
);
create index releases_case on fin.releases (case_id, org_id);
create index releases_lawsuit on fin.releases (lawsuit_id, org_id);
create index releases_pending on fin.releases (org_id) where status = 'pending';
create index releases_received_entry on fin.releases (received_entry_id);
create index releases_entry on fin.releases (entry_id);

create table fin.shares (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  release_id uuid not null,
  case_id uuid not null,
  party_id uuid references cases.parties (id) on delete set null,
  person_id uuid,
  minor boolean not null default false,
  gross_cents bigint not null,
  fees_cents bigint not null default 0,
  costs_cents bigint not null default 0,
  held_cents bigint not null default 0,
  held jsonb not null default '[]'::jsonb,
  payable_cents bigint not null,
  status text not null,
  due_on date,
  paid_on date,
  paid_by uuid references core.profiles (id) on delete set null,
  paid_by_one boolean not null default false,
  paid_entry_id uuid,
  hold_decision text,
  hold_decided_by uuid references core.profiles (id) on delete set null,
  hold_decided_at timestamptz,
  minor_order text,
  minor_order_by uuid references core.profiles (id) on delete set null,
  minor_order_at timestamptz,
  client_confirmed_at timestamptz,
  unique (id, org_id),
  foreign key (release_id, org_id) references fin.releases (id, org_id) on delete cascade,
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (person_id, org_id) references core.people (id, org_id) on delete set null (person_id),
  foreign key (paid_entry_id, org_id) references fin.entries (id, org_id) on delete set null (paid_entry_id),
  constraint shares_status check (status in ('owed', 'held', 'minor', 'paid', 'direct')),
  constraint shares_sum check (
    gross_cents >= 0 and fees_cents >= 0 and costs_cents >= 0 and held_cents >= 0 and payable_cents >= 0
    and fees_cents + costs_cents + held_cents + payable_cents = gross_cents),
  constraint shares_held check (jsonb_typeof(held) = 'array'),
  constraint shares_paid check (status <> 'paid' or paid_on is not null),
  constraint shares_decision check (hold_decision is null or hold_decision in ('lowered', 'paid_whole', 'resent')),
  constraint shares_minor check (
    (minor_order is null or minor_order in ('deposited', 'released', 'accounts'))
    and (minor_order is null or minor))
);
create index shares_release on fin.shares (release_id, org_id);
create index shares_case on fin.shares (case_id, org_id);
create index shares_party on fin.shares (party_id);
create index shares_person on fin.shares (person_id);
create index shares_due on fin.shares (org_id, due_on) where status = 'owed';
create index shares_paid_by on fin.shares (paid_by);
create index shares_paid_entry on fin.shares (paid_entry_id);
create index shares_hold_decided_by on fin.shares (hold_decided_by);
create index shares_minor_order_by on fin.shares (minor_order_by);

create table fin.client_accounts (
  person_id uuid primary key,
  org_id uuid not null,
  kind text not null,
  pix_key text,
  bank text,
  agency text,
  account text,
  given_at timestamptz not null default now(),
  foreign key (person_id, org_id) references core.people (id, org_id) on delete cascade,
  constraint client_accounts_kind check (kind in ('pix', 'conta')),
  constraint client_accounts_data check (
    (kind = 'pix' and pix_key is not null and char_length(pix_key) between 4 and 100
     and bank is null and agency is null and account is null)
    or (kind = 'conta' and pix_key is null and bank is not null and agency is not null and account is not null
        and char_length(btrim(bank)) between 2 and 80 and agency ~ '^[0-9-]{1,12}$' and account ~ '^[0-9Xx-]{1,20}$'))
);
create index client_accounts_org on fin.client_accounts (org_id);

-- ---------- The papers a client gets ----------
-- The receipt of a payment of a bill of a case (recibo) and the statement of account of a part passed on or paid by
-- the court (prestacao): owed (OneJur issues it, or it waits for a person where the firm keeps it so), issued (its
-- document), failed (after its tries, for a person to ask again) or void (its payment or its transfer was undone).
-- One document per paper, whatever the tries; a part passed on again owes a new round.
create table fin.client_papers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null,
  case_id uuid not null,
  person_id uuid,
  payment_id uuid,
  share_id uuid,
  round int not null default 1,
  payer text,
  cents bigint not null,
  paid_on date not null,
  about text,
  status text not null default 'owed',
  requested_by uuid references core.profiles (id) on delete set null,
  requested_at timestamptz,
  attempts int not null default 0,
  error text,
  issued_document_id uuid,
  issued_at timestamptz,
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (person_id, org_id) references core.people (id, org_id) on delete set null (person_id),
  foreign key (payment_id, org_id) references fin.bill_payments (id, org_id) on delete cascade,
  foreign key (share_id, org_id) references fin.shares (id, org_id) on delete cascade,
  foreign key (issued_document_id, org_id) references docs.issued_documents (id, org_id)
    on delete set null (issued_document_id),
  constraint client_papers_kind check (
    (kind = 'recibo' and payment_id is not null and share_id is null and payer is not null and about is not null)
    or (kind = 'prestacao' and share_id is not null and payment_id is null)),
  constraint client_papers_status check (status in ('owed', 'issued', 'failed', 'void')),
  constraint client_papers_cents check (cents > 0),
  constraint client_papers_round check (round >= 1),
  constraint client_papers_text check (
    (payer is null or char_length(btrim(payer)) between 1 and 200)
    and (about is null or char_length(btrim(about)) between 1 and 300)),
  constraint client_papers_issued check ((status = 'issued') = (issued_at is not null) or status = 'void'),
  constraint client_papers_void check ((status = 'void') = (voided_at is not null)),
  constraint client_papers_error check (error is null or error ~ '^[a-z][a-z0-9_]{1,59}$')
);
create unique index client_papers_receipt_once on fin.client_papers (payment_id) where kind = 'recibo';
create unique index client_papers_statement_once on fin.client_papers (share_id, round) where kind = 'prestacao';
create index client_papers_case on fin.client_papers (case_id, org_id);
create index client_papers_person on fin.client_papers (person_id);
create index client_papers_owed on fin.client_papers (org_id) where status in ('owed', 'failed');
create index client_papers_document on fin.client_papers (issued_document_id);
create index client_papers_requested_by on fin.client_papers (requested_by);

-- ---------- The client's state the books write ----------
-- A client with a bill to receive of one of their cases past its day is "Inadimplente" in Pessoas and in the
-- conversation's card (FI-082): the day the oldest such bill fell due, written by the books' commands, never the value.
alter table core.people add column overdue_since date;
create index people_overdue on core.people (org_id) where overdue_since is not null;

-- ---------- Marks ----------
-- Every table of the books moves the firm's `financeiro`; those of a case move its `dinheiro` too. None is test data:
-- erasing a test firm's data keeps its books, a case's link lost (FI-088).
insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('ref.finance_chart', 'reference', null, null, null, null, null, false),
  ('fin.access', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.firm_settings', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.categories', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.cost_centers', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.accounts', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.account_state', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.statements', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.statement_lines', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.rules', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.series', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.bills', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.entries', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.bill_payments', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.closings', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.invoices', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.budgets', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.fee_terms', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.case_finance', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.case_costs', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.fee_splits', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.releases', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.shares', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false),
  ('fin.client_accounts', 'marks', 'financeiro', 'org_id', null, null, null, false),
  ('fin.client_papers', 'marks', 'financeiro', 'org_id', 'case_id', 'dinheiro', null, false);

-- ---------- What OneJur does in the books ----------
-- The three kinds counted before (FI-080) and the others the books record (FI-A24, D22 recommended: every act on the
-- ledger, counted where it spares a person, the minutes the operator's data).
insert into ref.work_kinds (kind, minutes, description) values
  ('fin.line_entered', 1.5, 'Lançou uma linha do extrato pela leitura da IA.'),
  ('fin.line_decided', 0.5, 'Decidiu uma linha do extrato pela regra.'),
  ('fin.receipt_issued', 5, 'Emitiu o recibo de um pagamento ao cliente.'),
  ('fin.statement_issued', 10, 'Emitiu a prestação de contas de uma parte ao cliente.'),
  ('fin.bill_settled', 1, 'Liquidou uma conta pela linha do extrato.'),
  ('fin.series_made', 2, 'Viu um movimento de todo mês e passou a escrever a conta dele.'),
  ('fin.series_bill', 1, 'Escreveu a próxima conta de uma série.'),
  ('fin.month_closed', 5, 'Fechou um mês dos livros no dia 25.'),
  ('fin.release_read', 3, 'Leu no extrato o dinheiro de um alvará.'),
  ('fin.transfer_read', 2, 'Leu no extrato o repasse de uma parte ao cliente.'),
  ('fin.fees_written', 3, 'Escreveu os honorários de um caso como contas a receber.'),
  ('fin.release_split', 10, 'Dividiu o dinheiro de um alvará entre os autores.'),
  ('fin.reminder_sent', 2, 'Lembrou o cliente de uma conta, em nome do escritório.'),
  ('fin.document_read', 2, 'Leu um documento e preencheu um lançamento ou uma conta.')
on conflict (kind) do nothing;

update ref.work_kinds w set family = 'financeiro', position = v.position, decision = v.decision
from (values
  ('fin.line_decided', 1110, 'finance_lines'),
  ('fin.line_entered', 1120, 'finance_lines'),
  ('fin.bill_settled', 1130, null),
  ('fin.series_made', 1140, null),
  ('fin.series_bill', 1150, null),
  ('fin.fees_written', 1160, null),
  ('fin.release_read', 1170, null),
  ('fin.release_split', 1180, null),
  ('fin.transfer_read', 1190, null),
  ('fin.receipt_issued', 1200, 'client_receipt'),
  ('fin.statement_issued', 1210, 'client_receipt'),
  ('fin.reminder_sent', 1220, null),
  ('fin.month_closed', 1230, null),
  ('fin.document_read', 1240, null)
) as v (kind, position, decision)
where w.kind = v.kind;
