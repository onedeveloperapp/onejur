-- 0019 · o fim do acesso e da visita pela hora guardada · onejur · 2026-12-10
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The end of the support's access and of a visit is an instant kept in the row (docs/PLANO.md 4.5, parity OP-017 and
-- OP-018): a job at that instant closes the row, so the support's card and the firm's list of visits, open on a
-- screen, move by their own mark (suporte) when the time is over, and nobody reads an access or a visit as live
-- after its end. Each net (worker.reconcile_support_access_lapse, worker.reconcile_support_visit_lapse) probes the
-- open rows by their end.
create index support_authorizations_due on core.support_authorizations (ends_at) where ended_at is null;
create index support_visits_due on ops.support_visits (ends_at) where ended_at is null;
