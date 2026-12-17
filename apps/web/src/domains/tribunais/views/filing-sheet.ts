// The sheet of who files a package by hand, the third way (parity TB-080; the owner of ONE, 2026-11-20): what the
// court's screen asks, in the order of its own steps, each value read from the case and ready to copy as the court's
// field takes it (a CPF's digits, a value in reais as "1.234,56"). The eproc's steps are TJSP's and TJRJ's manuals for
// lawyers (TJSP, "Da distribuição de inicial", 13/04/2026 and 20/07/2026; TJRJ, v1.0); the PJe's are the words the
// case's card had for it; a system whose screens no manual gave (the Projudi of TJGO) is guided by what every filing
// asks. What the court's screen asks and the case does not have is said missing, never filled in: a claimant's e-mail
// and mobile where the screen refuses a claimant without them (`asks_contact`, the eproc of TJSP). Pure: the database's
// answer (api.package_sheet) in, the guide out; its words are keys of the courts' catalog, said where it is drawn.
import { formatCep, formatCnpj, formatCpf, formatPhoneBr, normalizeMobileBr, onlyDigits } from "@onejur/fields";
import { ageOn, isMinorOn, PRIORITY_AGE, SPECIAL_PRIORITY_AGE } from "@onejur/rules/processo";
import { brazilianMoney, CLASS_OF_KIND } from "../robot/facts.ts";
import { courtDay } from "./days.ts";
import type { TribunaisKey } from "./words.ts";

export type SheetPerson = {
  partyId: string;
  name: string | null;
  cpf: string | null;
  birthDate: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  email: string | null;
  phone: string | null;
  /** The claimant's answer on free justice, when one was given: asks it, or not. */
  freeJustice: boolean | null;
  /** Who answers for a minor. */
  guardian: { name: string | null; cpf: string | null; email: string | null; phone: string | null } | null;
};

export type SheetScreen = {
  key: string;
  name: string;
  host: string;
  /** How the lawyer signs in: the certificate where the court signs by it (the PJe). */
  loginKind: "password_app" | "password_email" | "certificate";
  /** The screen refuses a claimant with no e-mail and mobile. */
  asksContact: boolean;
};

/** A file of the package, in the order it goes to the court's system. */
export type SheetFile = { position: number; name: string; label: string; kind: string; bytes: number; signed: boolean };

/** What api.package_sheet answers of a package ready to file, read. */
export type FilingSheetData = {
  packageId: string;
  lawsuitId: string | null;
  caseId: string | null;
  kind: "juizado" | "comum";
  court: string;
  courtState: string | null;
  system: string;
  screen: SheetScreen | null;
  comarca: string | null;
  unit: string | null;
  valueCents: number | null;
  codes: { class: number | null; subject: number | null; moral: number | null };
  claimants: SheetPerson[];
  defendant: SheetDefendant | null;
  /** Every defendant, in order, the first being `defendant` (a lawsuit may have more than one). */
  defendants: SheetDefendant[];
  /** The class and the subject a lawyer confirmed for the lawsuit; null where none was given. */
  areaFiling: { class: string | null; subject: string | null } | null;
  lawyers: { userId: string; name: string; oab: { uf: string; number: string } | null }[];
  files: SheetFile[];
};

type SheetDefendant = { name: string | null; cnpj: string | null; cpf: string | null; address: string | null };

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((item) => item && typeof item === "object").map(record) : [];
const code = (value: unknown): number | null => {
  const n = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
};

/** The database's answer, read; null when it is not one (a package no longer ready, or another firm's). */
export function filingSheetOf(raw: unknown): FilingSheetData | null {
  const row = record(raw);
  const packageId = text(row.package_id);
  const court = text(row.court);
  const system = text(row.system);
  if (!packageId || !court || !system || (row.kind !== "juizado" && row.kind !== "comum")) return null;
  const screen = record(row.screen);
  const codes = record(row.codes);
  const defendant = row.defendant ? record(row.defendant) : null;
  const areaFiling = row.area_filing ? record(row.area_filing) : null;
  const screenKey = text(screen.key);
  const screenName = text(screen.name);
  const screenHost = text(screen.host);
  return {
    packageId,
    lawsuitId: text(row.lawsuit_id),
    caseId: text(row.case_id),
    kind: row.kind,
    court,
    courtState: text(row.court_state),
    system,
    screen:
      screenKey && screenName && screenHost
        ? {
            key: screenKey,
            name: screenName,
            host: screenHost,
            loginKind:
              screen.login_kind === "password_email" || screen.login_kind === "certificate"
                ? screen.login_kind
                : "password_app",
            asksContact: screen.asks_contact === true,
          }
        : null,
    comarca: text(row.comarca),
    unit: text(row.unit),
    valueCents: typeof row.value_cents === "number" && row.value_cents > 0 ? row.value_cents : null,
    codes: { class: code(codes.class), subject: code(codes.subject), moral: code(codes.moral) },
    areaFiling:
      areaFiling && (text(areaFiling.class) || text(areaFiling.subject))
        ? { class: text(areaFiling.class), subject: text(areaFiling.subject) }
        : null,
    claimants: list(row.claimants).flatMap((person) => {
      const partyId = text(person.party_id);
      if (!partyId) return [];
      const guardian = person.guardian ? record(person.guardian) : null;
      return [
        {
          partyId,
          name: text(person.name),
          cpf: text(person.cpf),
          birthDate: text(person.birth_date),
          street: text(person.street),
          number: text(person.number),
          complement: text(person.complement),
          district: text(person.district),
          city: text(person.city),
          state: text(person.state),
          zip: text(person.zip),
          email: text(person.email),
          phone: text(person.phone),
          freeJustice: typeof person.free_justice === "boolean" ? person.free_justice : null,
          guardian:
            guardian && text(guardian.name)
              ? {
                  name: text(guardian.name),
                  cpf: text(guardian.cpf),
                  email: text(guardian.email),
                  phone: text(guardian.phone),
                }
              : null,
        },
      ];
    }),
    defendant:
      defendant && (text(defendant.name) || text(defendant.cnpj) || text(defendant.cpf))
        ? {
            name: text(defendant.name),
            cnpj: text(defendant.cnpj),
            cpf: text(defendant.cpf),
            address: text(defendant.address),
          }
        : null,
    defendants: list(row.defendants)
      .map((one) => ({
        name: text(one.name),
        cnpj: text(one.cnpj),
        cpf: text(one.cpf),
        address: text(one.address),
      }))
      .filter((one) => one.name || one.cnpj || one.cpf),
    lawyers: list(row.lawyers).flatMap((lawyer) => {
      const userId = text(lawyer.user_id);
      if (!userId) return [];
      const oab = record(lawyer.oab);
      const uf = text(oab.uf);
      const number = text(oab.number);
      return [{ userId, name: text(lawyer.name) ?? "", oab: uf && number ? { uf, number } : null }];
    }),
    files: list(row.files).flatMap((file) => {
      const name = text(file.name);
      if (!name || typeof file.position !== "number") return [];
      return [
        {
          position: file.position,
          name,
          label: text(file.label) ?? name,
          kind: text(file.kind) ?? "other",
          bytes: typeof file.bytes === "number" ? file.bytes : 0,
          signed: file.signed === true,
        },
      ];
    }),
  };
}

// ---------- The guide ----------

/** A key of the courts' catalog and its values, said where the guide is drawn. */
export type SheetWords = { key: TribunaisKey; values?: Record<string, string | number> };

/** One value the court's screen asks. */
export type SheetRow = {
  id: string;
  label: SheetWords;
  /** The value as a person reads it: the case's own (a name, a number), or the words of a choice ("Requerida"). */
  shown: string | SheetWords | null;
  /** What the copy button writes, as the court's field takes it; null where the screen has a list to choose from. */
  copy: string | null;
  /** Whose the value is, when it is not the claimant's own (a minor's contact is who answers for them). */
  note?: SheetWords;
  /** The court's screen asks it and the case does not have it: which of a claimant's contact, and whose. */
  missing?: { field: "email" | "mobile"; whose: string };
  /** A long value (an address) takes the whole line. */
  wide?: boolean;
};

/** Values of one thing on a step: the lawsuit, a claimant, the defendant, the files. */
export type SheetGroup = { id: string; title: SheetWords | null; rows: SheetRow[] };

/** A step of the court's screen, by its own name, with what to do there and the values it asks. */
export type GuideStep = { id: string; title: SheetWords; hint: SheetWords; groups: SheetGroup[] };

/**
 * How the files go to the court's system: signed on its own screens (`court`), or already signed by OneJur with the
 * cloud certificate of a lawyer of the lawsuit (`signed`). A system that takes each file already signed holds its
 * package until every file is (`files_to_sign`), so a package ready to file is one or the other.
 */
export type FilingFiles = "court" | "signed";

/** How the files of a package go: signed already when every one of them is. */
export const filingFilesOf = (sheet: FilingSheetData): FilingFiles =>
  sheet.files.length > 0 && sheet.files.every((file) => file.signed) ? "signed" : "court";

const row = (
  id: string,
  label: TribunaisKey,
  shown: string | SheetWords | null,
  copy: string | null = typeof shown === "string" ? shown : null,
  extra: Partial<SheetRow> = {},
): SheetRow => ({ id, label: { key: label }, shown, copy, ...extra });

/** A Brazilian mobile as the screen takes it (eleven digits, no country), and as a person reads it. */
function mobileOf(phone: string | null): { shown: string; copy: string } | null {
  if (!phone) return null;
  const mobile = normalizeMobileBr(phone);
  const digits = mobile.ok ? mobile.digits : onlyDigits(phone).replace(/^55(?=\d{10,11}$)/u, "");
  return digits ? { shown: formatPhoneBr(digits), copy: digits } : null;
}

/** A name of a court's table with its code there, when the platform has it: "Procedimento Comum Cível, código 7". */
const coded = (name: string, codeOf: number | null): string | SheetWords =>
  codeOf ? { key: "sheet.coded", values: { name, code: codeOf } } : name;

const cpfRow = (id: string, label: TribunaisKey, cpf: string | null): SheetRow | null => {
  const digits = onlyDigits(cpf ?? "");
  return digits ? row(id, label, digits.length === 11 ? formatCpf(digits) : digits, digits) : null;
};

const RITE: Record<FilingSheetData["kind"], TribunaisKey> = {
  juizado: "sheet.rite_juizado",
  comum: "sheet.rite_comum",
};

/** The rows of the lawsuit itself: where it goes, its kind, its class, its value. */
function lawsuitRows(sheet: FilingSheetData): SheetRow[] {
  const kind = CLASS_OF_KIND[sheet.kind] ?? null;
  const rows: (SheetRow | null)[] = [
    sheet.comarca ? row("processo.comarca", "sheet.comarca", sheet.comarca) : null,
    sheet.unit ? row("processo.unidade", "sheet.unit", sheet.unit) : null,
    row("processo.rito", "sheet.rite", { key: RITE[sheet.kind] }, null),
    // A lawsuit whose class a lawyer confirmed files under it, with no area of the platform's own.
    sheet.areaFiling ? null : row("processo.area", "sheet.area", { key: "sheet.area_civil" }, null),
    sheet.areaFiling?.class
      ? row("processo.classe", "sheet.class", sheet.areaFiling.class)
      : kind && !sheet.areaFiling
        ? row("processo.classe", "sheet.class", coded(kind.classe, sheet.codes.class), kind.classe)
        : null,
    sheet.valueCents
      ? row("processo.valor", "sheet.value", `R$ ${brazilianMoney(sheet.valueCents)}`, brazilianMoney(sheet.valueCents))
      : row("processo.valor", "sheet.value", { key: "sheet.value_none" }, null),
  ];
  return rows.filter((item): item is SheetRow => item !== null);
}

/** The lawyers of the lawsuit, by their registration at the bar, as the screen includes "outros advogados". */
function lawyerRows(sheet: FilingSheetData): SheetRow[] {
  return sheet.lawyers.flatMap((lawyer) =>
    lawyer.oab
      ? [
          {
            id: `advogado.${lawyer.userId}`,
            label: { key: "sheet.lawyer", values: { name: lawyer.name } },
            shown: `OAB/${lawyer.oab.uf} ${lawyer.oab.number}`,
            copy: `${lawyer.oab.uf}${onlyDigits(lawyer.oab.number)}`,
          } satisfies SheetRow,
        ]
      : [],
  );
}

/** The subjects: the one a lawyer confirmed, or the moral damage with its code in the CNJ's table. */
function subjectRows(sheet: FilingSheetData): SheetRow[] {
  if (sheet.areaFiling) {
    return sheet.areaFiling.subject
      ? [row("processo.assunto_principal", "sheet.subject_main", sheet.areaFiling.subject)]
      : [];
  }
  const moral = "Indenização por Dano Moral";
  return [
    row(
      "processo.assunto_complementar",
      "sheet.subject_extra",
      coded(moral, sheet.codes.moral),
      sheet.codes.moral ? String(sheet.codes.moral) : moral,
    ),
  ];
}

/**
 * The values of one claimant: who they are, who answers for a minor, their address and their contact. A represented
 * minor's contact is who answers for them; where the screen asks a contact the case does not have, it is missing.
 */
function claimantGroup(person: SheetPerson, index: number, sheet: FilingSheetData, today: string): SheetGroup {
  const key = `autor.${index + 1}`;
  const minor = isMinorOn(person.birthDate, today) === true;
  const asks = sheet.screen?.asksContact === true;
  const rows: (SheetRow | null)[] = [
    cpfRow(`${key}.cpf`, "sheet.cpf", person.cpf),
    person.name ? row(`${key}.nome`, "sheet.name", person.name) : null,
    person.birthDate ? row(`${key}.nascimento`, "sheet.birth", courtDay(person.birthDate)) : null,
    person.freeJustice === null
      ? null
      : row(
          `${key}.justica_gratuita`,
          "sheet.free_justice",
          { key: person.freeJustice ? "sheet.requested" : "sheet.not_requested" },
          null,
        ),
  ];
  if (minor && person.guardian) {
    rows.push(row(`${key}.representante.nome`, "sheet.guardian", person.guardian.name));
    rows.push(cpfRow(`${key}.representante.cpf`, "sheet.guardian_cpf", person.guardian.cpf));
  }
  const zip = onlyDigits(person.zip ?? "");
  rows.push(
    zip ? row(`${key}.cep`, "sheet.zip", zip.length === 8 ? formatCep(zip) : zip, zip) : null,
    person.street ? row(`${key}.logradouro`, "sheet.street", person.street) : null,
    person.number ? row(`${key}.numero`, "sheet.number", person.number) : null,
    person.complement ? row(`${key}.complemento`, "sheet.complement", person.complement) : null,
    person.district ? row(`${key}.bairro`, "sheet.district", person.district) : null,
    person.city ? row(`${key}.cidade`, "sheet.city", person.city) : null,
    person.state ? row(`${key}.uf`, "sheet.state", person.state) : null,
  );
  // A represented minor's contact is who answers for them, by rule; anybody else's is their own.
  const contact = minor && person.guardian ? person.guardian : person;
  const fromGuardian = contact !== person;
  const note: SheetWords | undefined = fromGuardian ? { key: "sheet.from_guardian" } : undefined;
  const whose = (fromGuardian ? person.guardian?.name : person.name) ?? "";
  const mobile = mobileOf(contact.phone);
  rows.push(
    contact.email
      ? row(`${key}.email`, "sheet.email", contact.email, contact.email, note ? { note } : {})
      : asks
        ? row(`${key}.email`, "sheet.email", null, null, { missing: { field: "email", whose } })
        : null,
    mobile
      ? row(`${key}.celular`, "sheet.mobile", mobile.shown, mobile.copy, note ? { note } : {})
      : asks
        ? row(`${key}.celular`, "sheet.mobile", null, null, { missing: { field: "mobile", whose } })
        : null,
  );
  return {
    id: key,
    title: {
      key: minor ? "sheet.claimant_minor" : "sheet.claimant",
      values: { position: index + 1, name: person.name ?? "" },
    },
    rows: rows.filter((item): item is SheetRow => item !== null),
  };
}

/**
 * Who answers in court, each defendant its own group in the lawsuit's order: a company by its CNPJ and registered
 * name, a person by the CPF and the name; with more than one, each group says which defendant it is.
 */
function defendantGroups(sheet: FilingSheetData): SheetGroup[] {
  const all = sheet.defendants.length > 0 ? sheet.defendants : sheet.defendant ? [sheet.defendant] : [];
  return all.map((defendant, index) => {
    const key = `reu.${index + 1}`;
    const cnpj = onlyDigits(defendant.cnpj ?? "");
    const cpf = onlyDigits(defendant.cpf ?? "");
    const rows: (SheetRow | null)[] = [
      cnpj ? row(`${key}.cnpj`, "sheet.cnpj", cnpj.length === 14 ? formatCnpj(cnpj) : cnpj, cnpj) : null,
      cpf ? cpfRow(`${key}.cpf`, "sheet.cpf", cpf) : null,
      defendant.name ? row(`${key}.nome`, cnpj ? "sheet.defendant" : "sheet.name", defendant.name) : null,
      defendant.address
        ? row(`${key}.endereco`, "sheet.address", defendant.address, defendant.address, { wide: true })
        : null,
    ];
    return {
      id: key,
      title:
        all.length > 1
          ? { key: "sheet.defendant_n", values: { position: index + 1, name: defendant.name ?? "" } }
          : null,
      rows: rows.filter((item): item is SheetRow => item !== null),
    };
  });
}

/** The priority of processing of an elderly claimant (Lei 10.741/2003, art. 71; CPC, art. 1.048, I). */
function priorityRows(sheet: FilingSheetData, today: string): SheetRow[] {
  const elders = sheet.claimants
    .map((person) => ({ name: person.name ?? "", age: ageOn(person.birthDate, today) }))
    .filter((person): person is { name: string; age: number } => person.age !== null && person.age >= PRIORITY_AGE)
    .sort((a, b) => b.age - a.age);
  if (elders.length === 0) return [];
  const special = elders.some((person) => person.age >= SPECIAL_PRIORITY_AGE);
  return [
    row(
      "processo.prioridade",
      "sheet.priority",
      { key: special ? "sheet.priority_elderly_80" : "sheet.priority_elderly" },
      null,
      { note: { key: "sheet.priority_who", values: { names: elders.map((person) => person.name).join(", ") } } },
    ),
  ];
}

/** The package's files, in the order they go, each by its name and what it is. */
function fileRows(sheet: FilingSheetData): SheetRow[] {
  return sheet.files.map((file) => ({
    id: `arquivo.${file.position}`,
    label: { key: "sheet.file", values: { position: file.position, label: file.label } },
    shown: file.name,
    copy: file.name,
    wide: true,
  }));
}

/** The words of how a lawyer signs in at a court's screen, by how it asks. */
const ACCESS: Record<SheetScreen["loginKind"], TribunaisKey> = {
  password_app: "sheet.access_app",
  password_email: "sheet.access_email",
  certificate: "sheet.access_certificate",
};

/** How a system with no screen of its own known is entered: its own words where it has them. */
const SYSTEM_ACCESS: Partial<Record<string, TribunaisKey>> = {
  projudi: "sheet.access_projudi",
  eproc: "sheet.access_eproc",
  pje: "sheet.access_pje",
};

/** How a lawyer gets into the court's screen: where, and the second factor it asks. */
function accessHint(sheet: FilingSheetData): SheetWords {
  if (sheet.screen) return { key: ACCESS[sheet.screen.loginKind], values: { host: sheet.screen.host } };
  return { key: SYSTEM_ACCESS[sheet.system] ?? "sheet.access_plain" };
}

/** The words of the files and of the signature, by the system and by how the files go. */
function filesHint(sheet: FilingSheetData, files: FilingFiles): SheetWords {
  if (files === "signed") return { key: "sheet.files_signed" };
  return { key: sheet.system === "pje" ? "sheet.files_pje" : "sheet.files_plain" };
}
function signHint(sheet: FilingSheetData, files: FilingFiles): SheetWords {
  if (files === "signed") return { key: "sheet.sign_signed" };
  return { key: sheet.system === "pje" ? "sheet.sign_pje" : "sheet.sign_plain" };
}

const group = (id: string, rows: SheetRow[]): SheetGroup[] => (rows.length > 0 ? [{ id, title: null, rows }] : []);

/**
 * The guide of a package, step by step, as its court's system shows them: the system's own steps where a manual gave
 * them, the steps of every filing otherwise. `files` is how the files go (signed on the court's screen, or signed by
 * OneJur); `today` decides who is a minor and who has the priority of the elderly.
 */
export function filingGuideOf(sheet: FilingSheetData, input: { files: FilingFiles; today: string }): GuideStep[] {
  const systemName = sheet.screen?.name ?? null;
  const claimants = sheet.claimants.map((person, index) => claimantGroup(person, index, sheet, input.today));
  const defendants = defendantGroups(sheet);
  const files = group("arquivos", fileRows(sheet));
  const access: GuideStep = {
    id: "access",
    title: systemName
      ? { key: "sheet.step_access", values: { system: systemName } }
      : { key: "sheet.step_access_plain" },
    hint: accessHint(sheet),
    groups: [],
  };
  const receipt: GuideStep = {
    id: "receipt",
    title: { key: "sheet.step_receipt" },
    hint: { key: "sheet.receipt" },
    groups: [],
  };
  const tjrj = sheet.court === "TJRJ";

  if (sheet.system === "eproc") {
    return [
      access,
      {
        id: "info",
        title: { key: "sheet.step_eproc_info" },
        hint: { key: tjrj ? "sheet.eproc_info_tjrj" : "sheet.eproc_info" },
        groups: [...group("processo", lawsuitRows(sheet)), ...group("advogados", lawyerRows(sheet))],
      },
      {
        id: "subjects",
        title: { key: "sheet.step_subjects" },
        hint: { key: "sheet.eproc_subjects" },
        groups: group("assuntos", subjectRows(sheet)),
      },
      {
        id: "claimants",
        title: { key: "sheet.step_eproc_claimants" },
        hint: { key: sheet.screen?.asksContact ? "sheet.eproc_claimants_contact" : "sheet.eproc_claimants" },
        groups: claimants,
      },
      {
        id: "defendants",
        title: { key: "sheet.step_eproc_defendants" },
        hint: { key: "sheet.eproc_defendants" },
        groups: defendants,
      },
      {
        id: "documents",
        title: { key: "sheet.step_eproc_documents" },
        // The eproc's own login signs the petition: the files go as they are, each with its type.
        hint: { key: tjrj ? "sheet.eproc_documents_tjrj" : "sheet.eproc_documents" },
        groups: [...group("prioridade", priorityRows(sheet, input.today)), ...files],
      },
      {
        id: "finish",
        title: { key: "sheet.step_eproc_finish" },
        hint: { key: "sheet.eproc_finish" },
        groups: [],
      },
      receipt,
    ];
  }

  if (sheet.system === "pje") {
    return [
      access,
      {
        id: "info",
        title: { key: "sheet.step_pje_initial" },
        hint: { key: "sheet.pje_initial" },
        groups: group(
          "processo",
          lawsuitRows(sheet).filter((item) => item.id !== "processo.valor"),
        ),
      },
      {
        id: "subjects",
        title: { key: "sheet.step_subjects" },
        hint: { key: "sheet.pje_subjects" },
        groups: group("assuntos", subjectRows(sheet)),
      },
      {
        id: "parties",
        title: { key: "sheet.step_parties" },
        hint: { key: "sheet.pje_parties" },
        groups: [...claimants, ...defendants],
      },
      {
        id: "features",
        title: { key: "sheet.step_pje_features" },
        hint: { key: "sheet.pje_features" },
        groups: group("caracteristicas", [
          ...lawsuitRows(sheet).filter((item) => item.id === "processo.valor"),
          ...priorityRows(sheet, input.today),
        ]),
      },
      {
        id: "documents",
        title: { key: "sheet.step_pje_documents" },
        hint: filesHint(sheet, input.files),
        groups: files,
      },
      { id: "finish", title: { key: "sheet.step_pje_finish" }, hint: signHint(sheet, input.files), groups: [] },
      receipt,
    ];
  }

  // A system whose screens no manual gave: what every filing asks, in its usual order.
  return [
    access,
    {
      id: "info",
      title: { key: "sheet.step_process" },
      hint: { key: "sheet.process" },
      groups: [
        ...group("processo", [...lawsuitRows(sheet), ...priorityRows(sheet, input.today)]),
        ...group("assuntos", subjectRows(sheet)),
        ...group("advogados", lawyerRows(sheet)),
      ],
    },
    {
      id: "parties",
      title: { key: "sheet.step_parties" },
      hint: { key: "sheet.parties" },
      groups: [...claimants, ...defendants],
    },
    { id: "documents", title: { key: "sheet.step_files" }, hint: filesHint(sheet, input.files), groups: files },
    { id: "finish", title: { key: "sheet.step_finish" }, hint: signHint(sheet, input.files), groups: [] },
    receipt,
  ];
}

/** Every row the court's screen asks that the case does not have, for the line that says it before the guide. */
export const missingRows = (steps: readonly GuideStep[]): NonNullable<SheetRow["missing"]>[] =>
  steps.flatMap((step) =>
    step.groups.flatMap((item) => item.rows.flatMap((one) => (one.missing ? [one.missing] : []))),
  );

/** Which of the contacts a step asks and the case lacks: the word of its chip. */
export function lackOf(step: GuideStep): "email" | "mobile" | "both" | null {
  const fields = new Set(missingRows([step]).map((item) => item.field));
  if (fields.size === 0) return null;
  return fields.size > 1 ? "both" : fields.has("email") ? "email" : "mobile";
}
