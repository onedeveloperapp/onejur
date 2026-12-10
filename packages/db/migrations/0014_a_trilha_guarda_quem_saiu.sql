-- 0014 · a trilha guarda quem saiu · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The trail keeps who acted after they leave (D10: the audit is kept while the firm is a client and five years
-- after). actor_id pointed at core.profiles with "on delete set null", which is an update of the trail, and the trail
-- refuses every update (private.audit_append_only): deleting the account of anybody who ever acted failed. Like
-- ops.entity_events.actor_id, it becomes a bare id: the row stays as written, and once the profile is gone the id
-- names nobody. The erasure of a person's data (D10, F1) decides what else of theirs goes; the trail is not part of
-- it.
-- 0012 made the table anew beside the one it renamed, so the constraint carries a suffix: found by what it is.
do $$
declare
  fk name;
begin
  select c.conname into strict fk
  from pg_constraint c
  where c.conrelid = 'ops.audit_events'::regclass
    and c.contype = 'f'
    and c.confrelid = 'core.profiles'::regclass;
  execute format('alter table ops.audit_events drop constraint %I', fk);
end
$$;
