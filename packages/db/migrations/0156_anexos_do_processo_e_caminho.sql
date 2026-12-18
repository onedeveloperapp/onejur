-- 0156 · anexos_do_processo_e_caminho · onejur-simuladores · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

--
-- The lawsuit's attachments a lawyer sends (the user, 2026-12-17: the petition came ready, with its proofs and
-- documents, and only one file had a place): each a file of the purpose lawsuit_attachment, a PDF or a photo, in the
-- order it was sent, named by the lawyer's words (the file's name by default). The filing package takes them after the
-- petition, the powers of attorney and the client's documents, as proofs; one taken out goes with its file. Written
-- only by the database's own functions; the case reads them through api.case_pieces.
create table lawsuits.attachments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  lawsuit_id uuid not null,
  file_id uuid not null,
  label text not null,
  position int not null,
  sent_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  unique (lawsuit_id, position),
  unique (file_id),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (lawsuit_id, org_id) references lawsuits.lawsuits (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete restrict,
  constraint attachments_label check (char_length(btrim(label)) between 1 and 120 and label !~ '[[:cntrl:]]'),
  constraint attachments_position check (position between 1 and 200)
);
create index attachments_org on lawsuits.attachments (org_id);
create index attachments_case on lawsuits.attachments (case_id, org_id);
create index attachments_lawsuit on lawsuits.attachments (lawsuit_id, org_id);
create index attachments_file on lawsuits.attachments (file_id, org_id);
create index attachments_sent_by on lawsuits.attachments (sent_by);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('lawsuits.attachments', 'marks', 'casos', 'org_id', 'case_id', 'pecas', null, true);

-- The path a case shows before the court follows what holds it now (caso-v4): documents, signature, the petition,
-- the filing. Every open case's state written by an earlier rule is due again ten minutes from now, so the worker of
-- this delivery is the one that reads it.
update cases.case_state s
set next_change_at = now() + interval '10 minutes'
from cases.cases c
where c.id = s.case_id
  and c.stage not in ('closed', 'refused')
  and s.rule_version <> 'caso-v4'
  and (s.next_change_at is null or s.next_change_at > now() + interval '10 minutes');
