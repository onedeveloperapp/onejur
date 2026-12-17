-- 0155 · peticao_enviada_pronta · onejur-simuladores · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

--
-- The petition a lawyer sends ready (the user, 2026-12-17: a case so specific that no model fits, whose petition the
-- lawyer wrote outside OneJur): the file they sent, a PDF or a Word document (source_file_id, taken back a day after,
-- as every file sent to be read), who sent it and when. While OneJur makes it the petition's PDF the piece is receiving;
-- then it is issued as OneJur's own would be, the PDF the filing package takes; a file that does not serve fails the
-- piece with why: it does not read (sent_unreadable), it is larger than a petition may be (sent_too_large), or the Word
-- document could not be made a PDF (sent_unconverted). The versions OneJur wrote before stay to be read.
alter table lawsuits.pieces
  add column source_file_id uuid,
  add column sent_by uuid references core.profiles (id) on delete set null,
  add column sent_at timestamptz,
  add constraint pieces_source foreign key (source_file_id, org_id) references docs.files (id, org_id)
    on delete set null (source_file_id),
  drop constraint pieces_status,
  add constraint pieces_status check (status in ('writing', 'review', 'approved', 'issued', 'failed', 'discarded',
    'receiving')),
  drop constraint pieces_failure,
  add constraint pieces_failure check ((status = 'failed') = (failure is not null) and (failure is null or failure in (
    'no_model', 'no_provider', 'answer_unusable', 'gave_up', 'sent_unreadable', 'sent_too_large', 'sent_unconverted'))),
  add constraint pieces_receiving check (status <> 'receiving' or sent_at is not null);
create index pieces_source on lawsuits.pieces (source_file_id, org_id);
create index pieces_sent_by on lawsuits.pieces (sent_by);
