// What the AI reads to propose the channel of a cost of marketing (parity MK-037; task marketing.canal_custo), and how
// its answer is read back. Who charged and the description, as the firm wrote them, with what identifies a person (an
// e-mail, a CPF, a CEP, a telephone) taken out before the model reads them. The database applies the answer
// (worker.cost_channel_proposed); nothing here decides anything. Pure.
import { maskIdentifiers } from "@onejur/rules/modelo-de-documento";

export const COST_CHANNEL_TASK = "marketing.canal_custo";

/** The channel a cost of marketing may take: never a referral nor a client who came back (Estatuto, art. 34, IV). */
export type CostChannel = "ads" | "organic" | "general";

/** What worker.cost_channel_target answers of one cost. */
export interface CostTarget {
  org_id: string;
  kind: "bill" | "entry";
  id: string;
  payee: string | null;
  description: string | null;
  tries: number;
  /** The proposal the firm's history or the vendors' list already gives; the AI reads only without one. */
  rule: { channel: CostChannel; by: "history" | "vendor"; reason?: string | null } | null;
}

const PAYEE_MOST = 120;
const DESCRIPTION_MOST = 300;

const cut = (value: string | null, most: number): string | null => {
  const text = maskIdentifiers(value ?? "")
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim();
  return text === "" ? null : text.slice(0, most);
};

/** The input the run records: who charged and the description, masked and cut. */
export function costChannelInput(target: Pick<CostTarget, "payee" | "description">): {
  quem_cobrou: string | null;
  descricao: string | null;
} {
  return { quem_cobrou: cut(target.payee, PAYEE_MOST), descricao: cut(target.description, DESCRIPTION_MOST) };
}

/** The message the model reads. */
export function costChannelMessage(input: ReturnType<typeof costChannelInput>): string {
  return [
    `Quem cobrou: ${input.quem_cobrou ?? "não dito"}.`,
    `Descrição da conta: ${input.descricao ?? "não dita"}.`,
    "Diga o canal e o motivo, com o objeto pedido.",
  ].join("\n");
}

const FROM_MODEL: Record<string, CostChannel> = { anuncio: "ads", procura_direta: "organic", geral: "general" };

/** The model's answer as the database keeps it: the channel and its reason, or null when it gave nothing usable. */
export function costChannelOf(output: unknown): { channel: CostChannel; reason: string | null } | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) return null;
  const answer = output as Record<string, unknown>;
  const channel = typeof answer.canal === "string" ? FROM_MODEL[answer.canal] : undefined;
  if (!channel) return null;
  const reason = typeof answer.motivo === "string" ? answer.motivo.trim() : "";
  return { channel, reason: reason === "" ? null : reason };
}
