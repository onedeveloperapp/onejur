-- 0031 · o custo de ia por escritorio e o console de ia · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).


-- The AI's cost per firm and the operator's console of AI (docs/PLANO.md 4.7 and 6, F2.4; parity IA-008, IA-011,
-- IA-016, IA-017, IA-020, IA-071 to IA-073, IA-A01). The cost of each firm by day is ai.spend_days (0028), read by the
-- operator in /admin/ia and in the firm's dossier; this migration adds what the console needs besides it:
--
--   ai.provider_health.has_key   whether the worker of production holds the provider's key (reported when it starts,
--                                worker.ai_provider_keys): the console refuses a version of a provider production has
--                                no key for (F2.4, the second part), and says so beside the provider's health.
--   ref.settings ai_usd_brl      the operator's exchange rate, for the cost in reais beside the dollars (none until the
--                                operator writes it: the console shows dollars only).
--   ai.quota_high                the attention of a firm that used 80% of the AI its plan includes in the month (the
--                                quota is the owner's number, D7, in core.firm_entitlements): opened by the run that
--                                crossed it, in the step that sums the month, for who manages the firm, and closed by
--                                the hourly ai.quota_lines once the month turns or the share falls (a quota raised).
alter table ai.provider_health
  add column has_key boolean,
  add column key_seen_at timestamptz;
