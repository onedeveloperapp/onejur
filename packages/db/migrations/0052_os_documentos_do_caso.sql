-- 0052 · os documentos do caso · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- What each case asks of its client (docs/PLANO.md F3; parity CA-037): one row per document the case needs, of each
-- claimant or of the case itself, read from the area's published script for the kind of case (its documents, each
-- essential or not) or, with no kind chosen, the identity and the proof of address of each claimant. Written when the
-- case opens and a claimant enters (private.case_needs_write); a need is never deleted once a document answered it.
-- Its state follows the document that answers it: owed, sending, checking, to_decide (a person decides OneJur's
-- suggestion), accepted, refused (with the reason the client reads) or not_have (the client said so of one that is
-- not essential, which the case then goes on without).
create table cases.needs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  party_id uuid references cases.parties (id) on delete cascade,
  key text not null,
  name text,
  kind text not null,
  essential boolean not null default true,
  state text not null default 'owed',
  document_id uuid,
  reason text,
  state_since timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  constraint needs_key check (key ~ '^[a-z0-9_]{1,60}$'),
  constraint needs_name check (name is null or char_length(btrim(name)) between 2 and 120),
  constraint needs_kind check (kind in ('identity', 'address_proof', 'income_proof', 'contract', 'evidence', 'receipt', 'other')),
  constraint needs_state check (state in ('owed', 'sending', 'checking', 'to_decide', 'accepted', 'refused', 'not_have')),
  constraint needs_not_have check (state <> 'not_have' or not essential),
  constraint needs_reason check ((state = 'refused') = (reason is not null) and (reason is null or char_length(reason) between 3 and 400))
);
create unique index needs_one on cases.needs (case_id, coalesce(party_id, '00000000-0000-0000-0000-000000000000'::uuid), key);
create index needs_case on cases.needs (case_id, org_id);
create index needs_party on cases.needs (party_id);
create index needs_org on cases.needs (org_id);

-- The documents of a case (parity CA-036, CA-040): each file a client sent by the link (or, later, the firm attached),
-- of a person of the case or of the case itself, with what OneJur's check said of it. The file is a docs.files row of
-- purpose case_document; the check runs on the interactive lane once its bytes are measured (docs.check_document). A
-- suggestion OneJur may act on alone becomes the decision (decided_how onejur); one the firm wants a person to see
-- waits (to_decide) with its approval; a person may decide or change any of them, with the second factor.
create table docs.case_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core.firms (id) on delete cascade,
  case_id uuid not null,
  party_id uuid references cases.parties (id) on delete cascade,
  need_id uuid references cases.needs (id) on delete set null,
  kind text not null,
  file_id uuid not null unique,
  source text not null,
  link_id uuid references cases.client_link_state (id) on delete set null,
  state text not null default 'sending',
  suggestion text,
  hold text,
  reason text,
  identified text,
  note text,
  name_on_document text,
  name_matches text,
  read jsonb not null default '{}'::jsonb,
  run_id uuid references ai.runs (id) on delete set null,
  approval_id uuid references ai.approvals (id) on delete set null,
  failed_code text,
  decided_how text,
  decided_by uuid references core.profiles (id) on delete set null,
  decided_at timestamptz,
  sent_at timestamptz,
  created_by uuid references core.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (case_id, org_id) references cases.cases (id, org_id) on delete cascade,
  foreign key (file_id, org_id) references docs.files (id, org_id) on delete cascade,
  constraint case_documents_kind check (kind in ('identity', 'address_proof', 'income_proof', 'contract', 'evidence', 'receipt', 'other')),
  constraint case_documents_source check (source in ('client', 'firm')),
  constraint case_documents_state check (state in ('sending', 'checking', 'to_decide', 'accepted', 'refused', 'failed')),
  constraint case_documents_suggestion check (suggestion is null or suggestion in ('accept', 'refuse')),
  constraint case_documents_hold check (hold is null or hold in ('identity_other_name', 'address_other_name', 'address_day_unread')),
  constraint case_documents_reason check (reason is null or char_length(reason) between 3 and 400),
  constraint case_documents_refused check (state <> 'refused' or reason is not null),
  constraint case_documents_texts check (
    coalesce(char_length(identified), 0) <= 80 and coalesce(char_length(note), 0) <= 300
    and coalesce(char_length(name_on_document), 0) <= 160),
  constraint case_documents_matches check (name_matches is null or name_matches in ('sim', 'nao', 'sem_nome')),
  constraint case_documents_read check (jsonb_typeof(read) = 'object'),
  constraint case_documents_failed check ((state = 'failed') = (failed_code is not null)),
  constraint case_documents_decided check (
    (state in ('accepted', 'refused')) = (decided_how is not null)
    and (decided_how is null) = (decided_at is null)
    and (decided_how is null or decided_how in ('onejur', 'person')))
);
create index case_documents_case on docs.case_documents (case_id, org_id);
create index case_documents_org on docs.case_documents (org_id, file_id);
create index case_documents_party on docs.case_documents (party_id);
create index case_documents_need on docs.case_documents (need_id);
create index case_documents_link on docs.case_documents (link_id);
create index case_documents_run on docs.case_documents (run_id);
create index case_documents_approval on docs.case_documents (approval_id);
create index case_documents_decided_by on docs.case_documents (decided_by);
create index case_documents_created_by on docs.case_documents (created_by);
create index case_documents_checking on docs.case_documents (created_at) where state = 'checking';

alter table cases.needs add constraint needs_document foreign key (document_id) references docs.case_documents (id) on delete set null;
create index needs_document on cases.needs (document_id);

insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic, reason, test_data) values
  ('cases.needs', 'marks', 'casos', 'org_id', 'case_id', 'documentos', null, false),
  ('docs.case_documents', 'marks', 'documentos', 'org_id', 'case_id', 'documentos', null, false);

-- A file a client sends by the link: a photo or a PDF, at most 30 MB, never taken back by its purpose (the case keeps it).
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description) values
  ('case_document', false, 31457280,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'], null,
   'Um documento de um caso, que o cliente manda pelo link.')
on conflict (purpose) do nothing;
