-- 0132 · o time e a folha · onejur · 2026-12-15
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- The people who work in the firm and the month's payroll (docs/PLANO.md F11; parity TR-059, TR-061 to TR-063, TR-065,
-- TR-066 and the payroll's half of TR-073; ONE's 0322 and 0323, with the owner's choices of 2026-12-03 as drawn on the
-- canvas of the Equipe):
--
--   work.team_people        each person who works in the firm, with an account in OneJur or without one (the
--                           reception, for the payroll): the bond (socio, associado, empregado, estagiario, prestador),
--                           which says where the pay goes (@onejur/rules/vinculo), the role's title, the cost centre of
--                           the books, the day of admission, the document of the admission OneJur read, and the exit
--                           (registered by who manages the team with its reason, the account taken out of the firm, or
--                           the person who left it) with the instant OneJur ended the account's access. Written by the
--                           commands that found a firm, accept an invitation, admit, change, take out or let a person
--                           leave (never by a trigger on core.memberships); every member of today is carried over
--                           below. A salary is never here.
--   work.payroll_months     a month of the firm's payroll, open until who operates the books closes it, with the
--                           accountant's report OneJur read (the reading it asked, and the file once its lines came),
--                           the day of pay and the total once closed. A closed month does not change.
--   work.payroll_lines      each person of the report with the gross, the charges, the benefits and the net, matched to
--                           the Time by the CPF, else by the whole name; a value OneJur read stays marked so until
--                           somebody writes over it; a name the Time does not have is asked in its own line.
--   ai.document_reads       takes the readings `admission` (the document of an admission, task
--                           equipe.admissao.leitura) and `payroll` (the accountant's report, task equipe.folha.leitura),
--                           asked only through the team and the payroll. The list keeps every reading 0130 left (pop).
--   ref.attention_kinds     `needs` takes `books_operate`: what waits only for who enters in the books (the payroll's
--                           month that ended and is still open, TR-025, TR-073), beside `books`, which is who reads them.
--   ref.file_purposes       `team` (the document of an admission, opened only by who manages the team) and `payroll`
--                           (the accountant's report, opened only by who reads the books), each taken back a day after
--                           its reservation when nothing names it (docs.take_back_upload).
--   ref.work_kinds          what OneJur does here: ends an account's access on the day of its exit, reads a document of an
--                           admission and the accountant's report, and writes the payroll's bills.

-- ---------- The people who work in the firm ----------
create table work.team_people (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  -- The account, while the person uses OneJur; none for who works without it, or before their invitation is accepted.
  user_id uuid references core.profiles (id) on delete set null,
  name text not null,
  -- The invitation's address, which links the account when it joins.
  email text,
  cpf text,
  job_title text,
  bond text,
  cost_center_id uuid,
  admitted_on date,
  -- The document of the admission OneJur read, opened only by who manages the team.
  file_id uuid,
  -- The exit: registered by a person with its reason, the account taken out of the firm, or the person who left it.
  left_on date,
  left_kind text,
  left_reason text,
  left_by uuid references core.profiles (id) on delete set null,
  -- When OneJur ended the account's access to the firm.
  access_ended_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (cost_center_id, org_id) references fin.cost_centers (id, org_id) on delete set null (cost_center_id),
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  constraint team_people_name check (name = btrim(name) and char_length(name) between 2 and 120 and name !~ '[[:cntrl:]]'),
  constraint team_people_email check (
    email is null or (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
                      and char_length(email) <= 254)),
  constraint team_people_cpf check (cpf is null or cpf ~ '^[0-9]{11}$'),
  constraint team_people_job check (
    job_title is null or (job_title = btrim(job_title) and char_length(job_title) between 2 and 80
                          and job_title !~ '[[:cntrl:]]')),
  constraint team_people_bond check (
    bond is null or bond in ('socio', 'associado', 'empregado', 'estagiario', 'prestador')),
  constraint team_people_left check (
    (left_on is null) = (left_kind is null)
    and (left_kind is null or left_kind in ('registered', 'account_removed', 'left_firm'))
    and ((left_kind = 'registered') = (left_reason is not null))
    and (left_reason is null or (left_reason = btrim(left_reason) and char_length(left_reason) between 3 and 300)))
);
create unique index team_people_user on work.team_people (org_id, user_id) where user_id is not null;
create unique index team_people_waiting_email on work.team_people (org_id, email)
  where user_id is null and email is not null and left_on is null;
create unique index team_people_file on work.team_people (file_id) where file_id is not null;
create index team_people_org on work.team_people (org_id, lower(name));
create index team_people_cpf on work.team_people (org_id, cpf) where cpf is not null;
create index team_people_user_id on work.team_people (user_id);
create index team_people_cost_center on work.team_people (cost_center_id);
create index team_people_left_by on work.team_people (left_by);
create index team_people_created_by on work.team_people (created_by);
create index team_people_access_due on work.team_people (left_on)
  where left_kind = 'registered' and access_ended_at is null and user_id is not null;

-- ---------- The month's payroll ----------
create table work.payroll_months (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  -- The first day of the month the payroll is of.
  month date not null,
  status text not null default 'open',
  -- The reading OneJur was asked for, and the report once its lines came; who sent it and when the lines came.
  reading_id uuid references ai.document_reads (id) on delete set null,
  file_id uuid,
  read_at timestamptz,
  read_by uuid references core.profiles (id) on delete set null,
  pay_on date,
  closed_at timestamptz,
  closed_by uuid references core.profiles (id) on delete set null,
  total_cents bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, month),
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  constraint payroll_months_month check (month = date_trunc('month', month)::date and month >= date '2000-01-01'),
  constraint payroll_months_status check (status in ('open', 'closed')),
  constraint payroll_months_closed check (
    (status = 'closed') = (closed_at is not null and total_cents is not null and pay_on is not null)),
  constraint payroll_months_total check (total_cents is null or total_cents between 0 and 100000000000)
);
create unique index payroll_months_file on work.payroll_months (file_id) where file_id is not null;
create index payroll_months_reading on work.payroll_months (reading_id);
create index payroll_months_read_by on work.payroll_months (read_by);
create index payroll_months_closed_by on work.payroll_months (closed_by);
create index payroll_months_open on work.payroll_months (org_id, month) where status = 'open';

create table work.payroll_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  month_id uuid not null,
  position int not null default 0,
  -- Whom it is of: a person of the Time, or a name of the report the Time does not have yet.
  team_person_id uuid,
  report_name text not null,
  report_cpf text,
  gross_cents bigint,
  charges_cents bigint,
  benefits_cents bigint,
  net_cents bigint,
  -- The values OneJur read and nobody wrote over yet.
  read_fields text[] not null default '{}',
  -- A name of the report a person said is not of the firm: it stays out of the payroll.
  set_aside_at timestamptz,
  set_aside_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (month_id, org_id) references work.payroll_months (id, org_id) on delete cascade,
  foreign key (team_person_id, org_id) references work.team_people (id, org_id) on delete set null (team_person_id),
  constraint payroll_lines_name check (
    report_name = btrim(report_name) and char_length(report_name) between 2 and 120 and report_name !~ '[[:cntrl:]]'),
  constraint payroll_lines_cpf check (report_cpf is null or report_cpf ~ '^[0-9]{11}$'),
  constraint payroll_lines_values check (
    coalesce(gross_cents, 0) between 0 and 100000000 and coalesce(charges_cents, 0) between 0 and 100000000
    and coalesce(benefits_cents, 0) between 0 and 100000000 and coalesce(net_cents, 0) between 0 and 100000000),
  constraint payroll_lines_read check (read_fields <@ array['gross', 'charges', 'benefits', 'net']::text[]),
  constraint payroll_lines_position check (position between 0 and 300)
);
create index payroll_lines_month on work.payroll_lines (month_id, position);
create index payroll_lines_person on work.payroll_lines (team_person_id);
create index payroll_lines_set_aside_by on work.payroll_lines (set_aside_by);

-- ---------- What OneJur reads, what waits and what is taken back ----------
alter table ai.document_reads
  drop constraint document_reads_reading,
  add constraint document_reads_reading check (reading in (
    'identity', 'address_proof', 'filing_receipt', 'case_cost', 'firm_paper', 'finance_document', 'invoice', 'pop',
    'admission', 'payroll'));

alter table ref.attention_kinds
  drop constraint attention_kinds_needs,
  add constraint attention_kinds_needs
    check (needs <@ array['manages', 'decides', 'books', 'books_operate', 'bar']::text[]);

insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('team', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], 24,
   'O documento da admissão de uma pessoa da equipe, aberto só por quem gerencia o time.'),
  ('payroll', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], 24,
   'O relatório da folha do mês que o contador enviou, aberto só por quem lê os livros.')
on conflict (purpose) do nothing;

insert into ref.work_kinds (kind, minutes, description) values
  ('work.team_access_ended', 2, 'Tirou o acesso de uma pessoa ao escritório no dia da saída dela.'),
  ('work.team_admission_read', 3, 'Leu o documento da admissão de uma pessoa e preencheu a admissão.'),
  ('work.payroll_read', 10, 'Leu o relatório da folha do contador e pôs cada pessoa no mês.'),
  ('work.payroll_bills', 5, 'Escreveu as contas a pagar da folha do mês nos livros.')
on conflict (kind) do nothing;

update ref.work_kinds w set family = v.family, position = v.position
from (values
  ('work.team_access_ended', 'escritorio', 1310),
  ('work.team_admission_read', 'escritorio', 1320),
  ('work.payroll_read', 'financeiro', 1245),
  ('work.payroll_bills', 'financeiro', 1246)
) as v (kind, family, position)
where w.kind = v.kind;

-- ---------- Marks ----------
-- The Time and the payroll move the firm's `equipe`; none is test data (erasing a test firm's data keeps its team).
insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('work.team_people', 'marks', 'equipe', 'org_id', null, null, null, false),
  ('work.payroll_months', 'marks', 'equipe', 'org_id', null, null, null, false),
  ('work.payroll_lines', 'marks', 'equipe', 'org_id', null, null, null, false);

-- ---------- Every member of today, carried over ----------
-- A partner's bond is the partner's; the others are said by who manages the team. The name is the one the person gave,
-- else the address before the @, else a word.
insert into work.team_people (org_id, user_id, name, email, bond, admitted_on)
select m.org_id, m.user_id,
  btrim(left(coalesce(
    case when char_length(btrim(regexp_replace(coalesce(p.display_name, ''), '\s+', ' ', 'g'))) >= 2
              and coalesce(p.display_name, '') !~ '[[:cntrl:]]'
         then btrim(regexp_replace(p.display_name, '\s+', ' ', 'g')) end,
    case when char_length(split_part(coalesce(u.email::text, ''), '@', 1)) >= 2
              and split_part(coalesce(u.email::text, ''), '@', 1) !~ '[[:cntrl:]]'
         then split_part(u.email::text, '@', 1) end,
    'Pessoa da equipe'), 120)),
  case when u.email is not null and lower(u.email::text) ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
            and char_length(u.email::text) <= 254 then lower(u.email::text) end,
  case when m.firm_function = 'socio' then 'socio' end,
  (m.created_at at time zone 'America/Sao_Paulo')::date
from core.memberships m
join core.profiles p on p.id = m.user_id
left join auth.users u on u.id = m.user_id
where not exists (select 1 from work.team_people t where t.org_id = m.org_id and t.user_id = m.user_id);
