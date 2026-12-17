-- 0154 · os_passos_do_tribunal · onejur · 2026-12-17
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).
--
-- The court's side of a case's way (caso-v3; parity CA-015; the user, 2026-12-17, missing ONE's drawn path): a case in
-- court is at the hearing, the judgment or the payment by what its lawsuits show, which worker.case_facts now reads.
-- The same facts give another state, and no fact moved: every state of a case in court written by an older rule is
-- due again, ten minutes from now, so the worker that reads it is the one of this commit (the delivery follows the
-- migration by a minute or two) and the hourly net (worker.reconcile_case_state) takes it from there.
update cases.case_state s
set next_change_at = now() + interval '10 minutes'
where s.holder = 'court'
  and s.rule_version <> 'caso-v3'
  and (s.next_change_at is null or s.next_change_at > now() + interval '10 minutes');
