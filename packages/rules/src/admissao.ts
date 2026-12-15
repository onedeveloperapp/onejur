/**
 * The document of an admission, read by OneJur (parity TR-061; ONE's lib/team/admission-reading.ts, carried; task
 * `equipe.admissao.leitura`): the contract of employment, of internship, of service or of association, or the
 * registration form, gives the person's name, CPF, the day they start, the role's title and the bond, kept only as far
 * as the form's checks hold. Never the salary nor a sensitive datum: the task's version asks none and this keeps none.
 * The reading decides nothing: who manages the team checks what was read before admitting. Pure.
 */
import { isValidCpf, onlyDigits } from "@onejur/fields";
import { isTeamBond, type TeamBond } from "./vinculo.ts";

export const ADMISSION_TASK = "equipe.admissao.leitura";

export interface AdmissionRead {
  /** It is a document of an admission, by the model's word. */
  isAdmission: boolean;
  name: string;
  /** Eleven digits whose check digits hold, or "". */
  cpf: string;
  /** The day they start: from 1950 on and at most a year after today, or "". */
  admittedOn: string;
  jobTitle: string;
  bond: TeamBond | "";
  /** What the person should check, in a sentence with no dash and no exclamation mark. */
  note: string;
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, most) : "";
const plain = (value: string): string => value.replace(/\s*[–—]\s*/gu, ", ").replace(/!/gu, ".");

/** A day of the calendar from 1950 on and not more than a year after `today`, or "". */
function startOf(value: unknown, today: string): string {
  const day = text(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return "";
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return "";
  const limit = new Date(`${today}T12:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + 365);
  return day >= "1950-01-01" && day <= limit.toISOString().slice(0, 10) ? day : "";
}

/** A name or a title as a person writes it: two letters at least, no control character. */
function nameOf(value: unknown, most: number): string {
  const said = plain(text(value, most));
  // eslint-disable-next-line no-control-regex
  return said.length >= 2 && !/[\u0000-\u001f]/u.test(said) ? said : "";
}

/** The answer of the reading, as the panel of an admission takes it. */
export function admissionReadingOf(raw: unknown, today: string): AdmissionRead {
  const answer = record(raw);
  const cpf = onlyDigits(text(answer.cpf, 20));
  return {
    isAdmission: answer.e_documento_de_admissao === true,
    name: nameOf(answer.nome, 120),
    cpf: cpf.length === 11 && isValidCpf(cpf) ? cpf : "",
    admittedOn: startOf(answer.data_admissao, today),
    jobTitle: nameOf(answer.cargo, 80),
    bond: isTeamBond(answer.vinculo) ? answer.vinculo : "",
    note: plain(text(answer.observacoes, 300)),
  };
}
