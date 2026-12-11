/**
 * OneJur's check of a document of a case (parity CA-040; ONE's `lib/cases/document-check.ts`): what the model is told
 * beside the file, and how its answer becomes a suggestion. Pure: the worker runs the task `caso.documento.conferencia`
 * and gives its answer here; the firm says, per decision (`document_check`), whether the suggestion acts alone.
 *
 * The model accepts or refuses by what it sees. A rule decides what the model is told not to decide: a proof of address
 * older than the months the firm's setting allows is refused, with the reason the client reads; one whose day could not
 * be read, one in another person's name, and an identity whose name is not the case's wait for a person (`hold`), so
 * OneJur never takes another's name or an old bill as the client's by itself.
 */
import { documentReadingOf, type ReadPersonField } from "./reading.ts";
import { cleanReply } from "./reply.ts";
import type { ScriptDocumentKind } from "./area-script.ts";

export const CHECK_TASK = "caso.documento.conferencia";

/** What each kind of document is, in the model's own words (never words of a screen, which may change). */
const KIND_FOR_MODEL: Record<ScriptDocumentKind, string> = {
  identity: "documento de identidade com foto (RG, CNH, passaporte, carteira de trabalho ou outro documento oficial)",
  address_proof: "comprovante de endereço (conta de água, luz, telefone, internet, banco ou contrato de aluguel)",
  income_proof:
    "comprovante de renda (holerite, extrato de benefício do INSS, declaração do imposto de renda ou carteira de trabalho)",
  contract: "contrato",
  evidence: "prova do que aconteceu (foto, conversa, mensagem ou documento)",
  receipt: "recibo, nota fiscal ou comprovante de uma despesa",
  other: "outro documento do caso",
};

export interface CheckBriefingInput {
  kind: ScriptDocumentKind;
  /** The name the case asks this document by (the area's script), when it has one. */
  needName: string | null;
  /** Whose it is; null for a document of the case itself. */
  personName: string | null;
  /** The case's area, by its name. */
  area: string | null;
}

/** What the model reads beside the file: what the document is said to be, whose it is, and the case's area. */
export function checkBriefing(input: CheckBriefingInput): string {
  const said = input.needName
    ? `${input.needName}, o documento que o escritório pediu ao cliente (${KIND_FOR_MODEL[input.kind] ?? KIND_FOR_MODEL.other})`
    : (KIND_FOR_MODEL[input.kind] ?? KIND_FOR_MODEL.other);
  return [
    `Documento dito: ${said}.`,
    input.personName
      ? `Pessoa a quem pertence: ${input.personName}.`
      : "Pessoa a quem pertence: não se aplica, é um documento do caso.",
    input.area ? `O caso: caso de ${input.area}.` : "O caso: sem área dita.",
    "Confira o arquivo anexo e responda com o objeto pedido.",
  ].join("\n");
}

/** Why a suggestion waits for a person even where the firm lets OneJur decide. */
export const HOLD_REASONS = ["identity_other_name", "address_other_name", "address_day_unread"] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];

export interface CheckOutcome {
  suggestion: "accept" | "refuse";
  /** For the client to read, when refused. */
  reason: string;
  identified: string;
  note: string;
  nameOnDocument: string;
  nameMatches: "sim" | "nao" | "sem_nome";
  /** What the document says of its person, for what the record lacks once it is accepted. */
  read: Partial<Record<ReadPersonField, string>>;
  /** Set when a person decides it whatever the firm's setting. */
  hold: HoldReason | null;
}

/** The reason the client reads when the model refused and wrote none. */
export const DEFAULT_REFUSAL =
  "Não deu para conferir este documento. Envie outra foto, do documento inteiro e com boa luz.";

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, most) : "";

/** `YYYY-MM-DD` minus whole months, clamped to the month's last day. */
function monthsBefore(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) - months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/**
 * The model's answer as a suggestion; null for an answer that is none (no decision). `today` is a day of Brasília and
 * `addressMonths` the setting `address_proof_months`.
 */
export function checkOutcomeOf(
  raw: unknown,
  context: { kind: ScriptDocumentKind; today: string; addressMonths: number },
): CheckOutcome | null {
  const answer = record(raw);
  if (answer.decisao !== "aceitar" && answer.decisao !== "recusar") return null;
  const matches =
    answer.confere_com_a_pessoa === "sim" || answer.confere_com_a_pessoa === "nao"
      ? answer.confere_com_a_pessoa
      : "sem_nome";
  const read = documentReadingOf(answer, context.today).person.values;
  delete read.full_name; // the name of a case is never changed by a document's reading
  let suggestion: CheckOutcome["suggestion"] = answer.decisao === "aceitar" ? "accept" : "refuse";
  let reason = suggestion === "refuse" ? (cleanReply(text(answer.motivo, 400), 400) ?? DEFAULT_REFUSAL) : "";
  let hold: HoldReason | null = null;

  if (suggestion === "accept" && context.kind === "address_proof") {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(text(record(answer.dados_lidos).data_referencia, 10))
      ? text(record(answer.dados_lidos).data_referencia, 10)
      : "";
    const months = Math.max(1, Math.trunc(context.addressMonths));
    if (!day || day > context.today) hold = "address_day_unread";
    else if (day < monthsBefore(context.today, months)) {
      suggestion = "refuse";
      const span = months === 1 ? "1 mês" : `${months} meses`;
      reason = `Este comprovante é de mais de ${span} atrás. Envie um dos últimos ${span}, com o seu endereço.`;
    } else if (matches === "nao") hold = "address_other_name";
  }
  if (suggestion === "accept" && context.kind === "identity" && matches === "nao") hold = "identity_other_name";
  if (reason.length < 3 && suggestion === "refuse") reason = DEFAULT_REFUSAL;

  return {
    suggestion,
    reason,
    identified: text(answer.tipo_identificado, 80),
    note: cleanReply(text(answer.observacoes, 300), 300) ?? "",
    nameOnDocument: text(answer.nome_no_documento, 160),
    nameMatches: matches,
    read,
    hold,
  };
}
