// A lawsuit of a batch as the court's channel takes it (the owner, 2026-12-15, D53; parity TB-078): what
// `filing_submission_to_send` hands, the package's files read from the store and the court's codes the operator keeps
// in its channel (`ref.machine_channels.codes`), made into the MNI's `LawsuitFiling`. Pure. What it cannot make is said
// in plain words that name no person: a code the court's table lacks is the operator's (`mni_codes_missing`), what the
// case's own record lacks is its lawyer's (`mni_filing_invalid`), and either keeps the lawsuit from being sent.
import { oabNumberKey, oabStateKey } from "@onejur/courts/oab";
import type { FilingDocument, FilingParty, LawsuitFiling } from "@onejur/courts/types";
import { mniProblems } from "../../../infra/mni.ts";
import { documentNameOf, type ToSend } from "../robot/facts.ts";

/**
 * The court's codes, as the operator writes them in `/admin/tribunais` (each comarca by its name in lower case and
 * with no accents, "goiania"): the class of each kind of procedure, the subjects of each problem (the first one the
 * main) and of the moral damage, the locality and its IBGE city, the competence of each kind, the judging body of
 * each comarca and kind, and the national code of each document kind the court takes.
 */
export type MniCodes = {
  classes?: Record<string, number>;
  subjects?: Record<string, number[]>;
  localities?: Record<string, { code?: string; ibge_city?: string }>;
  competences?: Record<string, number>;
  judging_bodies?: Record<string, Record<string, { code?: string; name?: string }>>;
  document_types?: Record<string, string>;
};

/** A file of the package as it goes: the PDF, and the signature over it when the package carries one. */
export type MniFile = { position: number; pdf: Uint8Array; signature: FilingDocument["signature"] };

export type MniFilingAnswer =
  | { ok: true; filing: LawsuitFiling }
  | { ok: false; reason: "mni_codes_missing" | "mni_filing_invalid"; problems: string[] };

/** A comarca's key in the court's codes: lower case, no accents, one space between words. */
export const placeKey = (text: string | null | undefined): string =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const digits = (value: string | null | undefined): string => String(value ?? "").replace(/\D/g, "");
const orNull = (value: string | null | undefined): string | null => (value && value.trim() ? value.trim() : null);

/**
 * A registration at the bar as the MNI writes it (`tipoCadastroOAB`): the state, seven digits and a letter. The
 * letter of a registration that has one is kept; one with none is a lawyer's own registration, "A". Null when the
 * registration is not one. Which letter each court reads is confirmed at its homologation.
 */
export function mniOab(oab: { uf: string; number: string } | null | undefined): string | null {
  if (!oab) return null;
  const state = oabStateKey(oab.uf);
  const found = /^(\d{1,7})([A-Z]?)$/.exec(oabNumberKey(oab.number));
  if (!/^[A-Z]{2}$/.test(state) || !found) return null;
  return `${state}${(found[1] ?? "").padStart(7, "0")}${found[2] || "A"}`;
}

const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** The codes as the channel keeps them, whatever of them is not of its shape left out. */
export function mniCodesOf(value: unknown): MniCodes {
  const raw = objectOf(value);
  const numbers = (entry: unknown): Record<string, number> =>
    Object.fromEntries(
      Object.entries(objectOf(entry)).filter((pair): pair is [string, number] => Number.isInteger(pair[1])),
    );
  const lists = Object.fromEntries(
    Object.entries(objectOf(raw.subjects)).flatMap(([key, list]) => {
      const codes = (Array.isArray(list) ? list : [list]).filter((code): code is number => Number.isInteger(code));
      return codes.length > 0 ? [[key, codes]] : [];
    }),
  );
  const texts = (entry: unknown): Record<string, string> =>
    Object.fromEntries(
      Object.entries(objectOf(entry)).flatMap(([key, code]) =>
        typeof code === "string" || typeof code === "number" ? [[key, String(code)]] : [],
      ),
    );
  return {
    classes: numbers(raw.classes),
    subjects: lists,
    localities: objectOf(raw.localities) as MniCodes["localities"],
    competences: numbers(raw.competences),
    judging_bodies: objectOf(raw.judging_bodies) as MniCodes["judging_bodies"],
    document_types: texts(raw.document_types),
  };
}

/** The lawsuit of `sent` as the MNI takes it, or why it cannot go. */
export function mniFilingOf(sent: ToSend, codesValue: unknown, files: MniFile[], now: Date): MniFilingAnswer {
  const codes = mniCodesOf(codesValue);
  const missing: string[] = [];
  const kind = sent.kind;
  const comarca = placeKey(sent.comarca);

  const classCode = codes.classes?.[kind];
  if (classCode === undefined) missing.push(`a classe do rito "${kind}"`);

  const area = sent.area_filing ?? null;
  const subjectKey = area ? placeKey(area.subject) : (sent.incident ?? "");
  const mainSubjects = codes.subjects?.[subjectKey] ?? [];
  if (mainSubjects.length === 0) missing.push(area ? "o assunto do caso" : `o assunto do problema "${subjectKey}"`);
  const moral = area ? [] : (codes.subjects?.moral ?? []);
  const subjectCodes = [...new Set([...mainSubjects, ...moral])];

  const locality = codes.localities?.[comarca];
  if (!comarca) missing.push("a comarca da ação");
  else if (!locality?.code) missing.push(`a localidade da comarca "${comarca}"`);
  else if (!/^\d{7}$/.test(locality.ibge_city ?? "")) missing.push(`o município IBGE da comarca "${comarca}"`);
  const body = codes.judging_bodies?.[comarca]?.[kind];
  if (comarca && (!body?.code || !body.name))
    missing.push(`o órgão julgador da comarca "${comarca}" no rito "${kind}"`);

  const ordered = [...files].sort((a, b) => a.position - b.position);
  const items = new Map(sent.items.map((item) => [item.position, item]));
  const typeless = new Set<string>();
  const documents: FilingDocument[] = ordered.map((file) => {
    const documentKind = items.get(file.position)?.document_kind ?? null;
    const typeCode = documentKind ? codes.document_types?.[documentKind] : undefined;
    if (!typeCode) typeless.add(documentKind ?? "sem tipo");
    return {
      id: `doc${file.position}`,
      typeCode: typeCode ?? "",
      description: documentNameOf(documentKind),
      pdf: file.pdf,
      signature: file.signature,
    };
  });
  for (const each of typeless) missing.push(`o tipo de documento "${each}"`);

  if (missing.length > 0) return { ok: false, reason: "mni_codes_missing", problems: missing };

  const lawyers = sent.lawyers.flatMap((lawyer) => {
    const oab = mniOab(lawyer.oab);
    return oab ? [{ name: lawyer.name, oab, cpf: orNull(digits(lawyer.cpf)) }] : [];
  });
  const plaintiffs: FilingParty[] = sent.claimants.map((claimant) => ({
    name: claimant.name ?? "",
    sex: "D",
    kind: "fisica",
    document: orNull(digits(claimant.cpf)),
    address:
      claimant.street && claimant.city && claimant.state
        ? {
            street: claimant.street,
            number: orNull(claimant.number),
            complement: orNull(claimant.complement),
            district: orNull(claimant.district),
            city: claimant.city,
            state: claimant.state.trim().toUpperCase(),
            zip: orNull(digits(claimant.zip)),
          }
        : null,
    lawyers,
    representedBy: claimant.guardian?.name
      ? { name: claimant.guardian.name, document: orNull(digits(claimant.guardian.cpf)) }
      : null,
  }));
  // Every defendant of the lawsuit, in order (a lawsuit may have more than one), each a party of the polo passivo.
  const opposing =
    sent.defendants && sent.defendants.length > 0 ? sent.defendants : sent.defendant ? [sent.defendant] : [];
  const defendants: FilingParty[] = opposing.map((one) => {
    const person = one.person === true || (!!digits(one.cpf) && !digits(one.cnpj));
    return {
      name: one.name ?? "",
      sex: "D",
      kind: person ? "fisica" : "juridica",
      document: orNull(digits(person ? one.cpf : one.cnpj)),
      address: null,
      lawyers: [],
      representedBy: null,
    };
  });

  const filing: LawsuitFiling = {
    localityCode: locality?.code ?? "",
    competence: codes.competences?.[kind] ?? null,
    judgingBody: { code: body?.code ?? "", name: body?.name ?? "", ibgeCity: locality?.ibge_city ?? "" },
    classCode: classCode ?? 0,
    subjects: subjectCodes.map((code, index) => ({ code, main: index === 0 })),
    value: sent.value_cents === null ? null : sent.value_cents / 100,
    plaintiffs,
    defendants,
    documents,
    sentAt: now,
  };
  const problems = [
    ...(lawyers.length === 0 ? ["a ação não tem advogado com registro na OAB"] : []),
    ...mniProblems(filing),
  ];
  return problems.length > 0 ? { ok: false, reason: "mni_filing_invalid", problems } : { ok: true, filing };
}
