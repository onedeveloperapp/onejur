-- 0117 · as familias do trabalho do onejur · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- What OneJur did, by family, for the page "Trabalho do OneJur" and the Hoje (docs/PLANO.md F7; parity TR-005, TR-049,
-- TR-050; the plan of the controladoria, phase 2, 2026-11-09): each kind of work gains its family, its place in the
-- family and the decision of the firm it follows; the acts of the client's conversation, papers and account join the
-- ledger; the month's summary keeps apart what a person approved and the test firm's acts; and the firm's estimates (its
-- minutes of a kind and the cost of an hour) are its own, read only by who decides for it.
--
--   ref.work_kinds          gains family, position and decision (a key of ai.autonomy_decisions, kept by name: the
--                           decisions are a seed, written after the migrations).
--   ops.work_months         gains assisted (what a person approved of what OneJur prepared) and tests (a test
--                           firm's acts); acts counts what OneJur did alone and stayed.
--   core.firm_work_minutes  the firm's minutes of a kind, in place of OneJur's.
--   core.firm_work_cost     the average cost of an hour of the firm's people, in cents.
alter table ref.work_kinds
  add column family text,
  add column position int not null default 0,
  add column decision text,
  add constraint work_kinds_family check (family is null or family in ('atendimento', 'documentos', 'relato', 'acoes',
    'pecas', 'protocolo', 'tribunal', 'prazos', 'avisos', 'biblioteca', 'financeiro', 'escritorio')),
  add constraint work_kinds_decision check (decision is null or decision ~ '^[a-z][a-z_]{2,40}$');

insert into ref.work_kinds (kind, minutes, description) values
  ('cases.opened_from_chat', 10, 'Abriu um caso pela conversa do cliente.'),
  ('msg.replied', 3, 'Respondeu ao cliente na conversa.'),
  ('cases.client_link_sent', 2, 'Mandou ao cliente o link do caso.'),
  ('docs.document_checked', 3, 'Conferiu um documento do cliente.'),
  ('docs.data_read', 3, 'Leu de um documento os dados da pessoa e os guardou na ficha.'),
  ('cases.account_transcribed', 10, 'Transcreveu o áudio do relato do cliente.'),
  ('cases.account_ordered', 15, 'Pôs em ordem os fatos do relato do cliente.'),
  ('docs.papers_issued', 10, 'Fez um papel para o cliente assinar, como a procuração.'),
  ('msg.client_notice', 2, 'Avisou o cliente de um passo do processo.')
on conflict (kind) do nothing;

update ref.work_kinds w set family = v.family, position = v.position, decision = v.decision
from (values
  ('cases.opened_from_chat', 'atendimento', 10, 'open_case_from_chat'),
  ('msg.replied', 'atendimento', 20, 'reply_client'),
  ('cases.client_link_sent', 'atendimento', 30, 'send_client_link'),
  ('cases.contact_asked', 'atendimento', 40, null),
  ('docs.document_checked', 'documentos', 110, 'document_check'),
  ('docs.data_read', 'documentos', 120, null),
  ('cases.contact_read', 'documentos', 130, null),
  ('cases.account_transcribed', 'relato', 210, null),
  ('cases.account_ordered', 'relato', 220, 'chronology'),
  ('lawsuits.planned', 'acoes', 310, 'create_lawsuits'),
  ('lawsuits.system_named', 'acoes', 315, null),
  ('lawsuits.system_approved', 'acoes', 316, 'court_system'),
  ('lawsuits.class_proposed', 'acoes', 320, null),
  ('cases.closed_by_platform', 'acoes', 400, 'close_case'),
  ('lawsuits.piece_written', 'pecas', 410, 'start_piece'),
  ('lawsuits.piece_approved', 'pecas', 420, 'piece_text'),
  ('lawsuits.piece_facts_written', 'pecas', 425, null),
  ('docs.papers_issued', 'pecas', 430, 'send_signature_papers'),
  ('filing.package_asked', 'protocolo', 505, 'request_package'),
  ('filing.package_built', 'protocolo', 510, null),
  ('filing.package_signed', 'protocolo', 520, 'sign_package'),
  ('filing.submission_filed', 'protocolo', 530, 'file_lawsuit'),
  ('filing.screen_filed', 'protocolo', 535, null),
  ('filing.number_found', 'protocolo', 540, null),
  ('lawsuits.djen_read', 'tribunal', 610, null),
  ('lawsuits.publication_triaged', 'tribunal', 620, 'publication_triage'),
  ('lawsuits.publication_deadline', 'tribunal', 630, 'publication_deadline'),
  ('lawsuits.hearing_recorded', 'tribunal', 640, 'publication_hearing'),
  ('lawsuits.history_read', 'tribunal', 645, null),
  ('lawsuits.course_read', 'tribunal', 650, null),
  ('lawsuits.outcome_read', 'tribunal', 700, 'record_outcome'),
  ('lawsuits.judgment_paths', 'tribunal', 710, null),
  ('lawsuits.amount_due', 'tribunal', 720, null),
  ('lawsuits.deadline_counted', 'prazos', 750, null),
  ('lawsuits.deadline_confirmed', 'prazos', 760, 'deadline_confirm'),
  ('lawsuits.hearing_on_calendar', 'prazos', 770, null),
  ('lawsuits.hearing_attendee', 'prazos', 780, null),
  ('lawsuits.hearing_brief', 'prazos', 790, null),
  ('lawsuits.session_limit', 'prazos', 795, null),
  ('msg.client_notice', 'avisos', 810, null),
  ('docs.model_from_document', 'biblioteca', 910, 'model_from_document'),
  ('core.office_read', 'escritorio', 1010, null),
  ('core.logo_color_read', 'escritorio', 1020, null),
  ('core.letterhead_copied', 'escritorio', 1030, null),
  ('core.personality_written', 'escritorio', 1040, null),
  ('core.area_script_written', 'escritorio', 1050, null)
) as v (kind, family, position, decision)
where w.kind = v.kind;

alter table ops.work_months
  add column assisted int not null default 0,
  add column tests int not null default 0,
  add constraint work_months_counts check (acts >= 0 and assisted >= 0 and tests >= 0);

create table core.firm_work_minutes (
  org_id uuid not null references core.firms (id) on delete cascade,
  kind text not null references ref.work_kinds (kind) on delete cascade,
  minutes numeric(6, 1) not null,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, kind),
  constraint firm_work_minutes_range check (minutes between 0 and 600)
);
create index firm_work_minutes_kind on core.firm_work_minutes (kind);
create index firm_work_minutes_updated_by on core.firm_work_minutes (updated_by);

create table core.firm_work_cost (
  org_id uuid primary key references core.firms (id) on delete cascade,
  hour_cents int not null,
  updated_by uuid references core.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint firm_work_cost_range check (hour_cents between 1 and 10000000)
);
create index firm_work_cost_updated_by on core.firm_work_cost (updated_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('core.firm_work_minutes', 'marks', 'ledger', 'org_id', null, null, null, false),
  ('core.firm_work_cost', 'marks', 'ledger', 'org_id', null, null, null, false);

-- The rollup reads the last two months of every firm by the instant; the months before it was written are summed once
-- here, from the ledger as it stands.
create index work_ledger_at on ops.work_ledger (at);
insert into ops.work_months (org_id, month, kind, acts, assisted, tests, minutes)
select l.org_id, date_trunc('month', l.at at time zone 'America/Sao_Paulo')::date, l.kind,
       count(*) filter (where not l.is_test and not l.assisted)::int,
       count(*) filter (where not l.is_test and l.assisted)::int,
       count(*) filter (where l.is_test)::int,
       coalesce(sum(k.minutes) filter (where not l.is_test and not l.assisted), 0)
from ops.work_ledger l
join ref.work_kinds k on k.kind = l.kind and k.counts
where l.undone_at is null
group by 1, 2, 3
on conflict (org_id, month, kind) do nothing;
