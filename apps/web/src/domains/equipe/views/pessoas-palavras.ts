// The words of the team's part "pessoas", said on the server and handed to its islands (no island carries a catalog):
// the refusals of its commands by code, a bond and where its pay goes, the reading of a document, and the money and
// the days as a person reads them.
import { formatCpf } from "@onejur/fields";
import { LOCALE } from "@onejur/content";
import { PAY_WAY, isTeamBond, type TeamBond } from "@onejur/rules/vinculo";
import { has, t, template } from "./words.ts";
import type { ReadDocumentWords } from "../../../ui/read-document.tsx";

/** The codes a command of the Time or the payroll may be refused with, and the upload's. */
export const PESSOAS_CODES = [
  "not_allowed",
  "factor_due",
  "in_visit",
  "no_firm",
  "invalid",
  "already_in_team",
  "already_member",
  "seats_full",
  "invitations_limit",
  "email",
  "firm_function",
  "name",
  "cpf",
  "bond",
  "job_title",
  "cost_center_id",
  "admitted_on",
  "file_id",
  "name_is_the_account",
  "not_found",
  "already_left",
  "left_on",
  "reason",
  "use_leave",
  "owner_cannot_leave",
  "only_owner_changes_managers",
  "file_not_found",
  "file_rejected",
  "file_not_sent",
  "reading_limit",
  "type_not_allowed",
  "too_large",
  "upload_failed",
  "file_not_readable",
  "image_too_large",
  "reading_held",
  "month",
  "month_closed",
  "file_of_another_month",
  "unmatched",
  "values_missing",
  "empty",
  "pay_on",
  "no_category",
  "books_closed",
  "cents",
  "team_person_id",
] as const;

/** The words of a refusal of the part, or the general ones. */
export function pessoasRefusal(code: string): string {
  const key = `pessoas.error.${code}`;
  return has(key) ? (template(key) ?? t("error.failed")) : t("error.failed");
}

/** Every refusal's words by code, for an island. */
export function pessoasRefusals(): Record<string, string> {
  return Object.fromEntries(PESSOAS_CODES.map((code) => [code, pessoasRefusal(code)]));
}

/** A word of the catalog by a key built from data, or the fallback. */
function said(key: string, fallback: string): string {
  return has(key) ? (template(key) ?? fallback) : fallback;
}

/** A bond as a person reads it ("Empregado"), or that it is still to say. */
export function bondWord(bond: TeamBond | string | null): string {
  return isTeamBond(bond) ? said(`time.bond.${bond}`, bond) : t("time.bond_none");
}

/** Where the pay of a bond goes ("pela folha"), or nothing. */
export function payWayWord(bond: TeamBond | string | null): string | null {
  return isTeamBond(bond) ? said(`time.pay.${PAY_WAY[bond]}`, "") || null : null;
}

/** The bonds as the choices of a form. */
export function bondOptions(): { value: string; label: string }[] {
  return (["socio", "associado", "empregado", "estagiario", "prestador"] as const).map((bond) => ({
    value: bond,
    label: bondWord(bond),
  }));
}

/** A day "2026-12-15" as a person reads it, "15/12/2026". */
export function dayWord(day: string | null): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}/u.test(day)) return "";
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
}

/** An instant as the day it falls on in Brasília. */
export function instantDay(at: Date | string | null): string {
  if (!at) return "";
  return new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(at));
}

/** A CPF in a list shows only its middle: "***.456.789-**". */
export function cpfMiddle(cpf: string | null): string | null {
  if (!cpf || cpf.length !== 11) return null;
  const whole = formatCpf(cpf);
  return `***${whole.slice(3, 12)}**`;
}

/** The CPF whole, for who manages the team in a person's panel. */
export const cpfWhole = (cpf: string | null): string | null => (cpf && cpf.length === 11 ? formatCpf(cpf) : null);

/** The words of the reading of the document of an admission, for the island. */
export function admissionReadingWords(): ReadDocumentWords {
  return {
    choose: t("time.admit_choose"),
    lead: template("time.admit_lead") ?? "",
    sending: t("time.admit_sending"),
    reading: template("time.admit_reading") ?? "",
    slow: t("time.admit_slow"),
    failed: t("error.failed"),
    errors: pessoasRefusals(),
  };
}

/** The words of the reading of the accountant's report, for the island. */
export function payrollReadingWords(again: boolean): ReadDocumentWords {
  return {
    choose: again ? t("folha.send_again") : t("folha.send_choose"),
    lead: template("folha.send_lead") ?? "",
    sending: t("folha.sending"),
    reading: template("folha.reading") ?? "",
    slow: t("folha.slow"),
    failed: t("error.failed"),
    errors: pessoasRefusals(),
  };
}
