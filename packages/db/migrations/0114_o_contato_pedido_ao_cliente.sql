-- 0114 · o contato pedido ao cliente · onejur · 2026-12-14
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).



-- OneJur asks the client the e-mail and the mobile a court's screen asks of a claimant (docs/PLANO.md F6; parity
-- TB-081; the owner of ONE: a person is asked only what only they know): where a planned lawsuit goes to a system whose
-- screen refuses a claimant with no e-mail and mobile (the eproc of TJSP), OneJur asks them as a round of the account's
-- questions, one per person (who answers for a minor in their place), on the link and in the conversation, and reads
-- the answer into the person's record where it had nothing (the rule contato-v1); the package waits until it comes.
--
--   cases.answers  gains person_id, whose contact a question asks (codes contato_1 to contato_5), and read_at, when
--                  OneJur read such an answer.
alter table cases.answers
  add column person_id uuid,
  add column read_at timestamptz,
  drop constraint answers_code,
  add constraint answers_code check (code in ('aviso', 'solucao', 'chegada', 'assistencia', 'gastos', 'consequencias',
    'parte', 'pedido') or code ~ '^peca_[1-5]$' or code ~ '^contato_[1-5]$'),
  add constraint answers_contact check ((code ~ '^contato_') = (person_id is not null)
    and (read_at is null or (code ~ '^contato_' and answer is not null))),
  add constraint answers_person_fk foreign key (person_id, org_id) references core.people (id, org_id) on delete cascade;
create index answers_person_id on cases.answers (person_id) where person_id is not null;
create index answers_contact_unread on cases.answers (answered_at) where person_id is not null and read_at is null
  and answer is not null;

insert into ref.work_kinds (kind, minutes, description) values
  ('cases.contact_asked', 3, 'Pediu ao cliente o e-mail e o celular que a tela do tribunal exige.'),
  ('cases.contact_read', 2, 'Leu da resposta do cliente o e-mail e o celular, e os guardou na ficha da pessoa.');
