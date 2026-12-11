/**
 * The papers a client signs, filled from the facts of the case (parity CA-047): the platform's general power of
 * attorney first, for a case whose area has no model of the firm's own (the firm's models join with the library, F5).
 * A paper with a fact missing never goes out: it says what is missing, and the case says it to the firm. Neutral words
 * for the person (never a guess at their gender), and nothing but what the record holds. Pure: no I/O, no clock.
 */

export const PAPER_RULE = "papeis-v1";

/** The platform's general power of attorney, provisional until its review (D23). */
export const PLATFORM_POWER_OF_ATTORNEY = "procuracao-geral-v1";

export interface PaperAddress {
  street: string;
  number?: string | null;
  complement?: string | null;
  district?: string | null;
  city: string;
  uf: string;
  postalCode: string;
}

export interface Grantor {
  name: string;
  cpf?: string | null;
  nationality?: string | null;
  address?: PaperAddress | null;
}

export interface Attorney {
  name: string;
  registrations: { uf: string; number: string }[];
}

export interface PowerOfAttorneyInput {
  grantor: Grantor;
  /** The firm's signers, who receive the powers. */
  attorneys: Attorney[];
  firm: { name: string; society?: { uf: string; number: string } | null };
  /** The day it is issued, YYYY-MM-DD, in Brasília. */
  day: string;
  /** What the lawsuit is about and against whom, when the case says it: the special clause names them. */
  subject?: string | null;
  opponent?: string | null;
}

/** What a paper needs and the record lacks: the person's CPF or address, or a signer of the firm with an OAB number. */
export type PaperMissing = "grantor_cpf" | "grantor_address" | "attorneys";

/** A block of text, as `@onejur/documents/letterhead` writes it on the firm's paper. */
export type PaperText =
  | { kind: "title"; text: string }
  | { kind: "paragraph"; text: string; indent?: boolean }
  | { kind: "signature"; name: string; detail?: string };

export type PaperResult = { ok: true; title: string; blocks: PaperText[] } | { ok: false; missing: PaperMissing[] };

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const clean = (text: string | null | undefined): string => (text ?? "").replace(/\s+/gu, " ").trim();

/** A CPF as it is printed, or null when it is not eleven digits. */
export function cpfPrinted(cpf: string | null | undefined): string | null {
  const digits = (cpf ?? "").replace(/\D/gu, "");
  return digits.length === 11 ? digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/u, "$1.$2.$3-$4") : null;
}

/** A day as a paper dates it: `11 de dezembro de 2026`. */
export function dayInWords(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(day);
  if (!match) throw new Error("day_invalid");
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) throw new Error("day_invalid");
  return `${Number(match[3])} de ${month} de ${match[1]}`;
}

/** An address on one line: `Rua das Flores, 100, apto 2, Setor Exemplo, Goiânia/GO, CEP 74000-000`. */
export function addressLine(a: PaperAddress): string {
  const cep = a.postalCode.replace(/\D/gu, "").replace(/^(\d{5})(\d{3})$/u, "$1-$2");
  return [clean(a.street), clean(a.number), clean(a.complement), clean(a.district), `${clean(a.city)}/${clean(a.uf)}`]
    .filter(Boolean)
    .concat(`CEP ${cep}`)
    .join(", ");
}

const complete = (a: PaperAddress | null | undefined): a is PaperAddress =>
  Boolean(
    a &&
    clean(a.street) &&
    clean(a.city) &&
    /^[A-Z]{2}$/u.test(clean(a.uf)) &&
    /^\d{8}$/u.test(a.postalCode.replace(/\D/gu, "")),
  );

const list = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;

/** The platform's general power of attorney, ad judicia et extra, filled, or what it lacks. */
export function powerOfAttorney(input: PowerOfAttorneyInput): PaperResult {
  const cpf = cpfPrinted(input.grantor.cpf);
  const address = input.grantor.address;
  const attorneys = input.attorneys
    .map((a) => ({ name: clean(a.name), registrations: a.registrations.filter((r) => clean(r.number) && clean(r.uf)) }))
    .filter((a) => a.name && a.registrations.length > 0);
  const missing: PaperMissing[] = [];
  if (!cpf) missing.push("grantor_cpf");
  if (!complete(address)) missing.push("grantor_address");
  if (attorneys.length === 0) missing.push("attorneys");
  if (missing.length > 0 || !cpf || !complete(address)) return { ok: false, missing };

  const name = clean(input.grantor.name);
  const nationality = clean(input.grantor.nationality).toLowerCase();
  const grantor = [name, nationality, `CPF ${cpf}`, `com endereço em ${addressLine(address)}`]
    .filter(Boolean)
    .join(", ");
  const named = list(
    attorneys.map(
      (a) => `${a.name}, ${a.registrations.map((r) => `OAB/${clean(r.uf)} ${clean(r.number)}`).join(" e ")}`,
    ),
  );
  const many = attorneys.length > 1;
  const society = input.firm.society
    ? `, sociedade inscrita na OAB/${clean(input.firm.society.uf)} sob o número ${clean(input.firm.society.number)}`
    : "";
  const subject = clean(input.subject);
  const opponent = clean(input.opponent);
  const special = subject
    ? `, em especial para propor e acompanhar a ação relativa a ${subject}${opponent ? `, em face de ${opponent}` : ""}`
    : "";
  return {
    ok: true,
    title: "Procuração",
    blocks: [
      { kind: "title", text: "PROCURAÇÃO" },
      { kind: "paragraph", text: `OUTORGANTE: ${grantor}.` },
      {
        kind: "paragraph",
        text: `${many ? "OUTORGADOS" : "OUTORGADO"}: ${named}, ${many ? "integrantes" : "integrante"} de ${clean(input.firm.name)}${society}.`,
      },
      {
        kind: "paragraph",
        text:
          "PODERES: pelo presente instrumento particular, a parte outorgante nomeia e constitui como " +
          (many
            ? "procuradores as pessoas outorgadas acima, a quem confere"
            : "procuradora a pessoa outorgada acima, a quem confere") +
          " os poderes da cláusula ad judicia et extra para o foro em geral, em qualquer " +
          "juízo, instância ou tribunal, para propor as ações competentes e defender seus interesses nas que lhe forem " +
          "propostas, seguindo umas e outras até decisão final, usando os recursos legais e acompanhando-os" +
          `${special}.`,
      },
      {
        kind: "paragraph",
        text:
          "Confere ainda os poderes especiais para receber citação, confessar, reconhecer a procedência do pedido, " +
          "transigir, desistir, renunciar ao direito sobre o qual se funda a ação, receber valores e dar quitação, " +
          "levantar alvarás, firmar compromisso e assinar declaração de hipossuficiência econômica (Código de Processo " +
          "Civil, art. 105), podendo substabelecer, com ou sem reserva de iguais poderes, e agir em conjunto ou " +
          "separadamente.",
      },
      { kind: "paragraph", text: `${clean(address.city)}/${clean(address.uf)}, ${dayInWords(input.day)}.` },
      { kind: "signature", name, detail: `CPF ${cpf}` },
    ],
  };
}
