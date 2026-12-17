// Where a statement and a line of it stand, in the words of the conciliation's page (FI-022): whose turn it is (a
// person's, OneJur's at work, done, or a failure), in one state and one line under it. What OneJur decided says by
// which step of its rule, and that it may err; what waits for a person says why. Said on the server.
import type { Tone } from "../../../ui/tone.ts";
import { money } from "./money.ts";
import { has, t } from "./words.ts";
import type { LineRow, StatementRow } from "./extrato-types.ts";

export interface StateWords {
  tone: Tone;
  state: string;
  detail: string | null;
}

/** The step of the rule that decided a line ("conciliacao-v1:bill"), or the AI's ("categorizacao-v1"), in words. */
export function ruleWords(rule: string | null): string | null {
  if (!rule) return null;
  const step = rule.startsWith("categorizacao") ? "ai" : (rule.split(":")[1] ?? "");
  const key = `extrato.rule.${step}`;
  return has(key) ? t(key) : null;
}

export function lineState(row: LineRow): StateWords {
  if (row.working) return { tone: "primary", state: t("extrato.line.working"), detail: null };
  if (row.state === "pending") {
    const why = row.repeated
      ? t("extrato.line.why_repeat")
      : row.undone
        ? t("extrato.line.why_undone")
        : row.suggested_category_name
          ? t("extrato.line.why_suggested", { category: row.suggested_category_name })
          : t("extrato.line.why_unknown");
    return { tone: "warning", state: t("extrato.line.waits"), detail: why };
  }
  const what =
    row.state === "ignored"
      ? t("extrato.line.nothing")
      : [row.category_name, row.counterparty].filter(Boolean).join(" · ") || null;
  if (row.decided_by_one) {
    const rule = ruleWords(row.decided_rule);
    return {
      tone: "success",
      state: t("extrato.line.by_one"),
      detail: [rule, what, t("extrato.line.may_err")].filter(Boolean).join(" · "),
    };
  }
  return {
    tone: "neutral",
    state: row.decided_by_name
      ? t("extrato.line.by_person", { name: row.decided_by_name })
      : t("extrato.line.by_someone"),
    detail: what,
  };
}

export function statementState(row: StatementRow): StateWords {
  if (row.status === "removed" && row.pdf_state === "refused" && row.pdf_problem !== "removed") {
    const key = `extrato.problem.${row.pdf_problem ?? ""}`;
    const why = has(key) ? t(key) : t("extrato.problem.reading_failed");
    const gap = row.pdf_gap_cents ? t("extrato.statement.pdf_gap", { value: money(row.pdf_gap_cents) }) : null;
    return {
      tone: "error",
      state: t("extrato.statement.pdf_refused"),
      detail: [why, gap, t("extrato.statement.use_ofx")].filter(Boolean).join(" "),
    };
  }
  if (row.status === "removed") {
    return {
      tone: "neutral",
      state: t("extrato.statement.removed"),
      detail: row.removed_reason
        ? t("extrato.statement.removed_by", {
            name: row.removed_by_name ?? t("extrato.someone"),
            reason: row.removed_reason,
          })
        : null,
    };
  }
  if (row.pdf_state === "reading") return { tone: "primary", state: t("extrato.statement.reading"), detail: null };
  if (row.status === "open") {
    return {
      tone: "warning",
      state: t("extrato.statement.unfinished"),
      detail: t("extrato.statement.unfinished_line"),
    };
  }
  const gap =
    row.balance_gap_cents === null
      ? null
      : Number(row.balance_gap_cents) === 0
        ? t("extrato.statement.matches")
        : t("extrato.statement.gap", { value: money(row.balance_gap_cents) });
  if (row.lines_working > 0) {
    return {
      tone: "primary",
      state:
        row.lines_working === 1
          ? t("extrato.statement.deciding_one")
          : t("extrato.statement.deciding", { count: row.lines_working }),
      detail: gap,
    };
  }
  const counts = [
    row.lines_by_one === 1
      ? t("extrato.statement.by_one_one")
      : t("extrato.statement.by_one", { count: row.lines_by_one }),
    row.lines_waiting === 1
      ? t("extrato.statement.waits_one")
      : t("extrato.statement.waits", { count: row.lines_waiting }),
  ].join(" · ");
  return {
    tone: row.lines_waiting > 0 ? "warning" : "success",
    state:
      row.lines_waiting === 1
        ? t("extrato.statement.waits_one")
        : row.lines_waiting > 0
          ? t("extrato.statement.waits", { count: row.lines_waiting })
          : t("extrato.statement.done"),
    detail: [counts, gap].filter(Boolean).join(" · "),
  };
}
