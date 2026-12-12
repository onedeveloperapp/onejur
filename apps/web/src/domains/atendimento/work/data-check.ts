// The check of a client's data in the conversation (parity AT-042; the chat's script of 2026-11-12, carried from ONE
// in part): what OneJur read of the identity and the proof of address shown in one message to confirm or correct; a
// correction of the name, the CPF or the birth date read and checked here; one of the address passed to a person; then,
// one at a time, what the papers need and no document gives (nationality, marital status, profession). One thing at a
// time: while a step waits, the client's answer is read by it, never by the turn.
import { isValidCpf, onlyDigits } from "@onejur/fields";
import type { Handler } from "../../../infra/worker/types.ts";
import { t } from "../views/words.ts";

export interface CheckPerson {
  id: string;
  full_name: string;
  cpf: string | null;
  birth_date: string | null;
  nationality: string | null;
  marital_status: string | null;
  profession: string | null;
  street: string | null;
  address_number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  uf: string | null;
  postal_code: string | null;
  checked: boolean;
  minor: boolean;
}

export type Step =
  | { step: "dados" }
  | { step: "campo" }
  | { step: "valor"; field: "full_name" | "cpf" | "birth_date" }
  | { step: "nacionalidade" }
  | { step: "nacionalidade_outra" }
  | { step: "estado_civil" }
  | { step: "profissao" };

export interface CheckResult {
  reply: string | null;
  step: Step | null;
  person?: Record<string, string>;
  checked?: boolean;
  call_team?: string;
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

/** The option a reply chooses: its number, its label, or one of its words. */
export function chooseOf<T extends { value: string; label: string; words: string[] }>(
  options: readonly T[],
  said: string,
) {
  const reply = plain(said);
  const number = /^(?:opcao )?(\d{1,2})$/u.exec(reply);
  if (number) return options[Number(number[1]) - 1] ?? null;
  return (
    options.find((option) => plain(option.label) === reply || option.words.some((word) => plain(word) === reply)) ??
    null
  );
}

const numbered = (labels: readonly string[]) => labels.map((label, index) => `${index + 1}. ${label}`).join("\n");

const DATA = [
  {
    value: "certo",
    label: t("check.ok"),
    words: ["sim", "certo", "tudo certo", "ok", "confere", "correto", "esta certo"],
  },
  { value: "corrigir", label: t("check.fix"), words: ["corrigir", "nao", "errado", "esta errado", "tem erro"] },
];
const FIELDS = [
  { value: "full_name", label: t("check.field.name"), words: ["nome", "o nome"] },
  { value: "cpf", label: "CPF", words: ["cpf", "o cpf"] },
  { value: "birth_date", label: t("check.field.birth"), words: ["nascimento", "data", "data de nascimento"] },
  { value: "address", label: t("check.field.address"), words: ["endereco", "o endereco", "cep"] },
];
const NATIONALITY = [
  { value: "brasileira", label: t("check.brazilian"), words: ["brasileira", "brasileiro", "brasil", "sim"] },
  { value: "outra", label: t("check.other"), words: ["outra", "estrangeira", "estrangeiro"] },
];
const MARITAL = [
  { value: "solteiro(a)", label: "Solteiro(a)", words: ["solteiro", "solteira"] },
  { value: "casado(a)", label: "Casado(a)", words: ["casado", "casada"] },
  { value: "união estável", label: "União estável", words: ["uniao estavel", "uniao"] },
  { value: "divorciado(a)", label: "Divorciado(a)", words: ["divorciado", "divorciada"] },
  { value: "separado(a)", label: "Separado(a)", words: ["separado", "separada"] },
  { value: "viúvo(a)", label: "Viúvo(a)", words: ["viuvo", "viuva"] },
];

const first = (name: string) => name.trim().split(/\s+/u)[0] ?? "";
const cpfWords = (cpf: string) =>
  cpf.length === 11 ? `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}` : cpf;
const dayWords = (day: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/u.exec(day);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : day;
};

function addressWords(p: CheckPerson): string | null {
  const street = [p.street, p.address_number].filter(Boolean).join(", ");
  const place = p.city ? `${p.city}${p.uf ? ` (${p.uf})` : ""}` : null;
  const cep =
    p.postal_code && /^\d{8}$/u.test(p.postal_code)
      ? `CEP ${p.postal_code.slice(0, 5)}-${p.postal_code.slice(5)}`
      : null;
  const parts = [street || null, p.complement, p.district, place, cep].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** What OneJur read, in one message, to confirm or correct. */
export function summary(p: CheckPerson): string {
  const lines = [t("check.summary", { name: first(p.full_name) }), t("check.line.name", { value: p.full_name })];
  if (p.cpf) lines.push(t("check.line.cpf", { value: cpfWords(p.cpf) }));
  if (p.birth_date) lines.push(t("check.line.birth", { value: dayWords(p.birth_date) }));
  const address = addressWords(p);
  if (address) lines.push(t("check.line.address", { value: address }));
  return `${lines.join("\n")}\n${numbered(DATA.map((o) => o.label))}`;
}

const ASK: Record<"nacionalidade" | "estado_civil" | "profissao", () => string> = {
  nacionalidade: () => `${t("check.ask.nationality")}\n${numbered(NATIONALITY.map((o) => o.label))}`,
  estado_civil: () => `${t("check.ask.marital")}\n${numbered(MARITAL.map((o) => o.label))}`,
  profissao: () => t("check.ask.profession"),
};

/** The next thing the papers need that no document gives, or the end of the check. */
export function nextOrDone(p: CheckPerson, person: Record<string, string> = {}): CheckResult {
  const now = { ...p, ...person } as CheckPerson;
  const missing: ("nacionalidade" | "estado_civil" | "profissao")[] = now.minor
    ? []
    : [
        ...(now.nationality ? [] : (["nacionalidade"] as const)),
        ...(now.marital_status ? [] : (["estado_civil"] as const)),
        ...(now.profession ? [] : (["profissao"] as const)),
      ];
  const next = missing[0];
  if (next) return { reply: ASK[next](), step: { step: next }, person };
  return { reply: t("check.done", { name: first(now.full_name) }), step: null, person, checked: true };
}

/** A corrected value, read and checked as the record checks it; or why it does not serve. */
export function readValue(
  field: "full_name" | "cpf" | "birth_date",
  said: string,
): { value: string } | { why: string } {
  const reply = said.trim();
  if (field === "cpf") {
    const digits = onlyDigits(reply);
    return digits.length === 11 && isValidCpf(digits) ? { value: digits } : { why: t("check.why.cpf") };
  }
  if (field === "birth_date") {
    const match = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/u.exec(reply);
    if (match) {
      const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
      const date = new Date(Date.UTC(year, month - 1, day));
      if (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day &&
        year > 1900
      ) {
        return { value: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
      }
    }
    return { why: t("check.why.birth") };
  }
  const name = reply.replace(/\s+/gu, " ");
  return name.length >= 3 && name.length <= 160 && /\p{L}/u.test(name) && name.includes(" ")
    ? { value: name }
    : { why: t("check.why.name") };
}

/** One step of the check: what the client said read by the step that waits, or the check begun. */
export function checkStep(person: CheckPerson, step: Step | null, said: string | null): CheckResult | null {
  if (!step) return { reply: summary(person), step: { step: "dados" } };
  if (!said) return null;
  const again = (question: string): CheckResult => ({ reply: `${t("check.again")}\n\n${question}`, step });
  switch (step.step) {
    case "dados": {
      const chosen = chooseOf(DATA, said);
      if (chosen?.value === "certo") return nextOrDone(person);
      if (chosen?.value === "corrigir")
        return { reply: `${t("check.which")}\n${numbered(FIELDS.map((o) => o.label))}`, step: { step: "campo" } };
      return again(summary(person));
    }
    case "campo": {
      const chosen = chooseOf(FIELDS, said);
      if (!chosen) return again(`${t("check.which")}\n${numbered(FIELDS.map((o) => o.label))}`);
      if (chosen.value === "address")
        return { reply: t("check.address_person"), step: null, call_team: t("check.call_address") };
      const field = chosen.value as "full_name" | "cpf" | "birth_date";
      return { reply: t(`check.write.${field}`), step: { step: "valor", field } };
    }
    case "valor": {
      const read = readValue(step.field, said);
      if ("why" in read) return { reply: read.why, step };
      const corrected = { ...person, [step.field]: read.value };
      return { reply: summary(corrected), step: { step: "dados" }, person: { [step.field]: read.value } };
    }
    case "nacionalidade": {
      const chosen = chooseOf(NATIONALITY, said);
      if (chosen?.value === "brasileira") return nextOrDone(person, { nationality: "brasileira" });
      if (chosen?.value === "outra")
        return { reply: t("check.ask.nationality_other"), step: { step: "nacionalidade_outra" } };
      return again(ASK.nacionalidade());
    }
    case "nacionalidade_outra": {
      const value = said.trim().replace(/\s+/gu, " ");
      if (value.length < 3 || value.length > 60) return again(t("check.ask.nationality_other"));
      return nextOrDone(person, { nationality: value.toLowerCase() });
    }
    case "estado_civil": {
      const chosen = chooseOf(MARITAL, said);
      return chosen ? nextOrDone(person, { marital_status: chosen.value }) : again(ASK.estado_civil());
    }
    case "profissao": {
      const value = said.trim().replace(/\s+/gu, " ");
      if (value.length < 2 || value.length > 120) return again(ASK.profissao());
      return nextOrDone(person, { profession: value.toLowerCase() });
    }
  }
}

interface CheckTarget {
  org_id: string;
  person: CheckPerson;
  step: (Step & { at?: string }) | null;
  said: string | null;
  may_begin: boolean;
  can_write: boolean;
}

export const dataCheck: Handler = async (ctx) => {
  const [row] = await ctx.sql<{ t: CheckTarget | null }[]>`select worker.data_check_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target || !target.can_write || target.person.checked) return;
  if (!target.step && !target.may_begin) return;
  const result = checkStep(target.person, target.step, target.said);
  if (!result) return;
  return async (tx) => {
    const [done] = await tx<{ ok: boolean }[]>`
      select worker.data_check_apply(${ctx.job.key}::uuid, ${tx.json(result as never)}::jsonb) as ok`;
    ctx.log("data_check", { step: result.step?.step ?? "end", written: done?.ok === true });
  };
};
