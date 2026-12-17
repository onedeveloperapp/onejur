// The rules of the fields the world writes in a form (docs/PLANO.md 6, F1: packages/fields goes as it was): what is
// checked, how each value is written on a screen, and what is stored. Store the digits (onlyDigits), never the
// masked string: a mask is presentation. With no dependency and no framework, so a screen, the worker and the
// database's tests read the same rules.

export type { AddressLookup, PostalAddress } from "./types.ts";

/** The 27 units of the federation, as the bar, the courts and the post write them. */
export const UFS = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
] as const;

export type Uf = (typeof UFS)[number];

/** Each unit's name, as a screen writes it. */
export const UF_NAMES: Readonly<Record<Uf, string>> = {
  AC: "Acre",
  AL: "Alagoas",
  AM: "Amazonas",
  AP: "Amapá",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MG: "Minas Gerais",
  MS: "Mato Grosso do Sul",
  MT: "Mato Grosso",
  PA: "Pará",
  PB: "Paraíba",
  PE: "Pernambuco",
  PI: "Piauí",
  PR: "Paraná",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RO: "Rondônia",
  RR: "Roraima",
  RS: "Rio Grande do Sul",
  SC: "Santa Catarina",
  SE: "Sergipe",
  SP: "São Paulo",
  TO: "Tocantins",
};

/** Whether a value is one of the 27 units, as written ("GO"). */
export const isUf = (value: unknown): value is Uf =>
  typeof value === "string" && (UFS as readonly string[]).includes(value);

/** Strips everything that is not a digit. Store this, never the masked value. */
export function onlyDigits(value: string): string {
  return value.replace(/\D/gu, "");
}

// ---------- CPF and CNPJ, checked by their digits ----------

function checkDigit(digits: string, weights: number[]): number {
  const sum = weights.reduce((acc, weight, i) => acc + Number(digits[i]) * weight, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** True when the check digits hold; the sequences of one repeated digit are refused. */
export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/u.test(cpf)) return false;
  const d1 = checkDigit(cpf, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = checkDigit(cpf, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return cpf[9] === String(d1) && cpf[10] === String(d2);
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/u.test(cnpj)) return false;
  const d1 = checkDigit(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = checkDigit(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return cnpj[12] === String(d1) && cnpj[13] === String(d2);
}

/** Either document, by its length. */
export function isValidCpfCnpj(value: string): boolean {
  const digits = onlyDigits(value);
  return digits.length <= 11 ? isValidCpf(digits) : isValidCnpj(digits);
}

export function formatCpf(value: string): string {
  return onlyDigits(value)
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/u, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/u, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/u, ".$1-$2");
}

export function formatCnpj(value: string): string {
  return onlyDigits(value)
    .slice(0, 14)
    .replace(/^(\d{2})(\d)/u, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/u, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/u, ".$1/$2")
    .replace(/(\d{4})(\d)/u, "$1-$2");
}

export function formatCpfCnpj(value: string): string {
  return onlyDigits(value).length <= 11 ? formatCpf(value) : formatCnpj(value);
}

// ---------- Phones: ten digits a landline, eleven a mobile with its 9 ----------

export function isValidPhoneBr(value: string): boolean {
  const d = onlyDigits(value);
  if (d.length !== 10 && d.length !== 11) return false;
  if (d[0] === "0") return false;
  return d.length === 10 || d[2] === "9";
}

/** As it is typed: "(62) 3212-3456", "(62) 99876-5432", partial while typing. */
export function formatPhoneBr(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 10) return d.replace(/^(\d{2})(\d)/u, "($1) $2").replace(/(\d{4})(\d{1,4})$/u, "$1-$2");
  return d.replace(/^(\d{2})(\d)/u, "($1) $2").replace(/(\d{5})(\d{1,4})$/u, "$1-$2");
}

export type MobileBrResult =
  { ok: true; digits: string } | { ok: false; reason: "empty" | "short" | "long" | "landline" | "invalid" };

/**
 * What people paste: WhatsApp copies "+55 62 99876-5432", thirteen digits; a trunk zero ("062...") is common too. The
 * country code and the zero go, the rest is judged as typed.
 */
function stripBrPrefixes(value: string): string {
  let d = onlyDigits(value);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 12 && d.startsWith("0")) d = d.slice(1);
  return d;
}

/**
 * A Brazilian mobile in eleven digits (the area code, the 9 and eight digits), or why it is not one. Landlines are
 * refused: this is for a number that has WhatsApp. Ten digits whose first local digit is 6 to 9 are almost always a
 * mobile written without its 9, so they read as "short", which is the message that helps.
 */
export function normalizeMobileBr(value: string): MobileBrResult {
  const d = stripBrPrefixes(value);
  if (!d) return { ok: false, reason: "empty" };
  if (d[0] === "0") return { ok: false, reason: "invalid" };
  if (d.length < 10) return { ok: false, reason: "short" };
  if (d.length > 11) return { ok: false, reason: "long" };
  if (d.length === 10) return { ok: false, reason: /[6-9]/u.test(d[2] ?? "") ? "short" : "landline" };
  if (d[2] !== "9") return { ok: false, reason: "invalid" };
  return { ok: true, digits: d };
}

/** The mask of a mobile while it is typed, tolerant of a pasted +55. */
export function formatMobileBrInput(value: string): string {
  return formatPhoneBr(stripBrPrefixes(value));
}

/** A WhatsApp as the database keeps it (55, the area code, the 9 and eight digits), written for a screen. */
export function formatWhatsapp(stored: string): string {
  return formatPhoneBr(stripBrPrefixes(stored));
}

// ---------- CEP ----------

export function isValidCep(value: string): boolean {
  return onlyDigits(value).length === 8;
}

/** "74000-000", partial while typing. */
export function formatCep(value: string): string {
  return onlyDigits(value)
    .slice(0, 8)
    .replace(/^(\d{5})(\d)/u, "$1-$2");
}

// ---------- A registration at the bar ----------

/** As the bar writes it: "OAB/GO 12.345", with the section's letter after a dash ("OAB/SP 123.456-A"). */
export function formatOab(registration: { uf: string; number: string }): string {
  const match = /^(\d+)([A-Z]?)$/u.exec(registration.number);
  const digits = match?.[1] ?? registration.number;
  const letter = match?.[2] ?? "";
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/gu, ".");
  return `OAB/${registration.uf} ${grouped}${letter ? `-${letter}` : ""}`;
}
