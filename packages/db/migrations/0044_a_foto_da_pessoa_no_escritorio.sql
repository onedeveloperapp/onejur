-- 0044 · a foto da pessoa no escritorio · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- A person's photo (docs/PLANO.md F1; parity ID-039; ONE's public bucket `avatars`): how the person appears to the firm,
-- so it is of the membership and leaves with it (private.member_photo_gone takes the file back). The browser cuts it
-- into a PNG of at most 256 by 256, the worker's measure checks it, and only the firm's own people open it.
alter table core.memberships
  add column photo_file_id uuid,
  add constraint memberships_photo foreign key (photo_file_id, org_id) references docs.files (id, org_id);
create index memberships_photo_file on core.memberships (photo_file_id, org_id);
