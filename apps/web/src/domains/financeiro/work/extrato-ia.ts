// What the AI is handed to say the category of a statement's lines no rule decided (FI-019; task
// financeiro.extrato.categorizacao), and how its answer is read back: the firm's chart and the lines, each numbered, each
// memo with what identifies a person or an account taken out (maskMemo, of the rule). The answer is the database's to
// apply (worker.lines_categorized); nothing here decides anything. Pure.
import { formatCents, maskMemo } from "@onejur/rules/conciliacao";

export const CATEGORIZE_TASK = "financeiro.extrato.categorizacao";
export const STATEMENT_PDF_TASK = "financeiro.extrato.pdf";

export interface CategorizeTarget {
  org_id: string;
  statement_id: string;
  categories: { id: string; kind: string; name: string }[];
  lines: { id: string; posted_on: string; cents: number | string; memo: string }[];
}

/** One answer as the database applies it: the line, the category chosen (or none), who, and whether it is sure. */
export interface CategorizeAnswer {
  line: string;
  category: string | null;
  who: string;
  sure: boolean;
}

const KIND_WORDS: Record<string, string> = {
  income: "receita",
  expense: "despesa",
  client_money: "dinheiro de cliente",
  partner_in: "dinheiro de sócio que entra",
  partner_out: "dinheiro de sócio que sai",
};

/** The briefing the model reads: the chart and the lines, each numbered from 1, the values in reais with their sign. */
export function categorizeBriefing(target: Pick<CategorizeTarget, "categories" | "lines">): string {
  const chart = target.categories
    .map((category, index) => `${index + 1}. ${KIND_WORDS[category.kind] ?? category.kind}: ${category.name}`)
    .join("\n");
  const lines = target.lines
    .map(
      (line, index) =>
        `${index + 1}. ${line.posted_on} · ${formatCents(Number(line.cents))} · ${maskMemo(line.memo) || "(sem histórico)"}`,
    )
    .join("\n");
  return `Categorias do plano de contas:\n${chart}\n\nLinhas do extrato:\n${lines}`;
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const whole = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

/**
 * The model's answer, back to the lines and categories it was handed by their numbers: a number out of range is none,
 * a line answered twice keeps its first answer. Lines the model did not answer are simply absent: they are asked once
 * all the same.
 */
export function categorizeAnswers(
  target: Pick<CategorizeTarget, "categories" | "lines">,
  output: unknown,
): CategorizeAnswer[] {
  const items = Array.isArray(record(output).linhas) ? (record(output).linhas as unknown[]) : [];
  const seen = new Set<string>();
  const answers: CategorizeAnswer[] = [];
  for (const raw of items) {
    const item = record(raw);
    const n = whole(item.n);
    const line = n !== null ? target.lines[n - 1] : undefined;
    if (!line || seen.has(line.id)) continue;
    seen.add(line.id);
    const c = whole(item.categoria);
    const category = c !== null && c > 0 ? (target.categories[c - 1]?.id ?? null) : null;
    const who = typeof item.quem === "string" ? item.quem.replace(/\s+/gu, " ").trim().slice(0, 120) : "";
    answers.push({ line: line.id, category, who, sure: item.certeza === "alta" && category !== null });
  }
  return answers;
}
