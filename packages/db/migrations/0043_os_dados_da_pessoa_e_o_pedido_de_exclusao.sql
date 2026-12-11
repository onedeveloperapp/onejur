-- 0043 · os dados da pessoa e o pedido de exclusao · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- A person's request over their own data (parity ID-A13, OP-A18; D10): the deletion of the account, asked by the
-- person, carried out by the operator (admin.delete_account) and answered by due_at, or withdrawn by the person, or
-- declined with the reason the person reads. One open at a time. The row outlives the account, as the record that the
-- request was answered in time, and then says nothing of anyone: no person, no note.
create table core.person_data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references core.profiles (id) on delete set null,
  kind text not null default 'deletion',
  note text,
  state text not null default 'open',
  asked_at timestamptz not null default now(),
  due_at timestamptz not null,
  remind_at timestamptz not null,
  reminded_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references core.profiles (id) on delete set null,
  answer text,
  constraint person_data_requests_kind check (kind in ('deletion')),
  constraint person_data_requests_state check (state in ('open', 'withdrawn', 'declined', 'done')),
  constraint person_data_requests_closed check ((state = 'open') = (closed_at is null)),
  constraint person_data_requests_declined check ((state = 'declined') = (answer is not null)),
  constraint person_data_requests_note check (note is null or char_length(note) <= 600),
  constraint person_data_requests_answer check (answer is null or char_length(answer) between 8 and 600),
  constraint person_data_requests_due check (remind_at <= due_at)
);
create unique index person_data_requests_one_open on core.person_data_requests (user_id) where state = 'open';
create index person_data_requests_user on core.person_data_requests (user_id, asked_at desc);
create index person_data_requests_closed_by on core.person_data_requests (closed_by);
create index person_data_requests_waiting on core.person_data_requests (due_at) where state = 'open';

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('core.person_data_requests', 'exempt', null, null,
   'A person''s own request, with no firm on its row, read on each load of their page and of the operator''s.');
