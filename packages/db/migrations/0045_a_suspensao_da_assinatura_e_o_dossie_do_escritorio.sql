-- 0045 · a suspensao da assinatura e o dossie do escritorio · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The operator suspends a firm's subscription (docs/PLANO.md F1; parity OP-032): while suspended it holds no plan, so
-- the firm falls to the operator's courtesy or to the floor (private.billing_settle), whatever the provider charges.
-- Taken back, it holds its plan again. With who and why, for the dossier and the trail.
alter table billing.subscriptions add column suspended_at timestamptz;
alter table billing.subscriptions add column suspended_by uuid;
alter table billing.subscriptions add column suspended_note text;
alter table billing.subscriptions add constraint subscriptions_suspended
  check ((suspended_at is null) = (suspended_note is null)
         and (suspended_note is null or char_length(suspended_note) between 8 and 500));
