-- 0037 · o_uso_da_faixa · onejur · 2026-12-11
-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam
-- (packages/db/README.md).

-- What a firm uses of its tier (docs/PLANO.md F1; parity ID-054; ONE's 0202), measured once a day by the job
-- billing.usage_day for every firm in one statement: the people of its team and its open invitations to join, beside
-- what the plan allows (assentos_max). The cases open and the numbers at the vendor join with F3 and F4, each a column
-- of its own. Nearing a ceiling, at the platform's shares (usage_alert_percents, 80 and 100), the line
-- billing.ceiling waits for who manages the firm and who decides for it, and their bell rings once a month for each
-- share: the same for the AI the plan includes (ia_cota_mes_micros), whose line is the AI domain's (ai.quota_high).
-- OneJur never stops a firm's work at a ceiling: only the seats lock, as they already do.
--
--   billing.usage_days  one row per firm and day of Brasília: what was measured, kept 13 months.
create table billing.usage_days (
  org_id uuid not null references core.firms (id) on delete cascade,
  day date not null,
  people integer not null,
  invitations integer not null,
  seats_max integer,
  measured_at timestamptz not null default now(),
  primary key (org_id, day),
  constraint usage_days_counts check (people >= 0 and invitations >= 0 and (seats_max is null or seats_max > 0))
);

insert into ops.mark_sources (table_name, state, topic, firm_column, reason) values
  ('billing.usage_days', 'marks', 'cobranca', 'org_id', null);
