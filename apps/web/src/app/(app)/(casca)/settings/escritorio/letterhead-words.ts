// The words of the letterhead's card (parity ID-033), from the identity domain's catalog, said on the server for both
// places that show it: Dados do escritório and the setup's step "O escritório".
import {
  identityRefusal,
  identityRefusals,
  identityTemplate,
  type FirmBrand,
  type FirmLetterhead,
} from "../../../../../domains/identidade/index.ts";
import type { LetterheadData, LetterheadWords } from "./letterhead-card.tsx";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** The card's data from the database's rows; with no row read, a letterhead nobody may change here. */
export function letterheadData(letterhead: FirmLetterhead | null, brand: FirmBrand | null): LetterheadData {
  return {
    state: letterhead?.state ?? null,
    problem: letterhead?.problem ?? null,
    word: letterhead?.source_mime === DOCX || letterhead?.paper?.kind === "word",
    paperFileId: letterhead?.state === "ready" ? (letterhead.paper_file_id ?? null) : null,
    stripped: letterhead?.paper?.stripped ?? false,
    missing: letterhead?.paper?.missing ?? [],
    confirmed: letterhead?.confirmed_at != null,
    canEdit: letterhead?.can_edit ?? false,
    hasLogo: brand?.logo_file_id != null,
  };
}

const PROBLEMS = [
  "source_rejected",
  "source_missing",
  "type_not_allowed",
  "not_pdf",
  "not_docx",
  "empty",
  "refused",
  "unavailable",
  "too_heavy",
] as const;

const REFUSALS = [
  "not_allowed",
  "factor_due",
  "file_rejected",
  "file_not_sent",
  "file_not_found",
  "upload_failed",
  "type_not_allowed",
  "too_large",
  "empty",
  "not_uploaded",
  "storage_unavailable",
  "storage_refused",
  "no_letterhead",
  "paper_not_ready",
] as const;

export function letterheadWords(): LetterheadWords {
  return {
    title: identityTemplate("letterhead.title"),
    lead: identityTemplate("letterhead.lead"),
    none: identityTemplate("letterhead.none"),
    send: identityTemplate("letterhead.send"),
    replace: identityTemplate("letterhead.replace"),
    types: identityTemplate("letterhead.types"),
    sending: identityTemplate("letterhead.sending"),
    confirming: identityTemplate("letterhead.confirming"),
    sent: identityTemplate("letterhead.sent"),
    copyingWord: identityTemplate("letterhead.copying_word"),
    copyingPdf: identityTemplate("letterhead.copying_pdf"),
    copyingDetail: identityTemplate("letterhead.copying_detail"),
    check: identityTemplate("letterhead.check"),
    sampleTitle: identityTemplate("letterhead.sample_title"),
    sampleOpen: identityTemplate("letterhead.sample_open"),
    samplePdf: identityTemplate("letterhead.sample_pdf"),
    sampleWord: identityTemplate("letterhead.sample_word"),
    pdfHow: identityTemplate("letterhead.pdf_how"),
    stripped: identityTemplate("letterhead.stripped"),
    fonts: identityTemplate("letterhead.fonts"),
    use: identityTemplate("letterhead.use"),
    confirmed: identityTemplate("letterhead.confirmed"),
    inUse: identityTemplate("letterhead.in_use"),
    waitsManager: identityTemplate("letterhead.waits_manager"),
    failed: identityTemplate("letterhead.failed"),
    problems: Object.fromEntries(
      PROBLEMS.map((code) => [code, identityTemplate(`letterhead.problem.${code}` as const)]),
    ),
    remove: identityTemplate("letterhead.remove"),
    removeTitle: identityTemplate("letterhead.remove_title"),
    removeLine: identityTemplate("letterhead.remove_line"),
    removed: identityTemplate("letterhead.removed"),
    back: identityTemplate("settings.back"),
    logoTaken: identityTemplate("letterhead.logo_taken"),
    onlyManagers: identityTemplate("letterhead.only_managers"),
    failedAct: identityRefusal("failed"),
    // What a file may be refused for is said of a letterhead, not of a logo.
    errors: {
      ...identityRefusals(REFUSALS),
      file_rejected: identityTemplate("letterhead.problem.source_rejected"),
      type_not_allowed: identityTemplate("letterhead.problem.type_not_allowed"),
      too_large: identityTemplate("letterhead.too_large"),
    },
  };
}
