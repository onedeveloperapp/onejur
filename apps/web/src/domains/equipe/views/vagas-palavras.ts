// The words of the hiring's screens (docs/PLANO.md F11; parity TR-067 to TR-071), said on the server from the equipe
// catalog: the refusals of the part's commands, and the words each island is given, the product's name in place and
// its own values ({n}, {name}) left for the island. Never the platform's name on the vacancy's public page.
import { boardWords } from "../../../ui/board-words.ts";
import type { AddCandidateWords } from "./vagas-adicionar.tsx";
import type { CandidateActWords } from "./vagas-candidato.tsx";
import type { VacancyFormWords } from "./vagas-form.tsx";
import type { CandidatesBoardWords } from "./vagas-quadro.tsx";
import { BONDS, MARK_STATES, READINGS, type Bond, type MarkState, type Reading } from "./vagas-tipos.ts";
import { has, t, template, type EquipeKey } from "./words.ts";
import { PROTECTED_FACTORS } from "@onejur/rules/vaga";

/** The codes a hiring command may be refused with. */
export const HIRING_CODES = [
  "not_allowed",
  "in_visit",
  "factor_due",
  "no_firm",
  "no_session",
  "not_found",
  "vacancy_closed",
  "vacancy_not_open",
  "not_draft",
  "title_invalid",
  "about_invalid",
  "bond_invalid",
  "cost_center_invalid",
  "criteria_invalid",
  "interviewers_invalid",
  "rule_invalid",
  "criteria_missing",
  "criteria_changed",
  "protected_criterion",
  "source_invalid",
  "not_in_bank",
  "name_invalid",
  "email_invalid",
  "phone_invalid",
  "already_applied",
  "file_invalid",
  "stage_invalid",
  "state_invalid",
  "reason_invalid",
  "body_invalid",
  "type_not_allowed",
  "too_large",
  "size_invalid",
  "storage_unavailable",
  "storage_refused",
  "invalid",
] as const;

/** The words of a hiring command's refusal, or the general ones. */
export function vagasRefusal(code: string): string {
  const key = `vagas.error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}

export function vagasRefusals(codes: readonly string[] = HIRING_CODES): Record<string, string> {
  return Object.fromEntries(codes.map((code) => [code, vagasRefusal(code)]));
}

/** A word of the catalog by a key built from data, with the general words when the key is not there. */
function word(key: string, fallback: EquipeKey = "vagas.event.other"): string {
  return has(key) ? t(key) : t(fallback);
}

export const vacancyBondWord = (bond: Bond): string => t(`vagas.bond.${bond}`);
export const stageWord = (stage: string): string => word(`vagas.stage.${stage}`, "vagas.stage.inscritos");
export const sourceWord = (source: string): string => word(`vagas.source.${source}`, "vagas.source.manual");
export const markWord = (state: MarkState): string => t(`vagas.mark.${state}`);
export const readingWord = (reading: Reading): string => t(`vagas.reading.${reading}`);
/** Why OneJur did not read a résumé, in words; none for a code the catalog does not know. */
export const readingCodeWord = (code: string | null): string | null =>
  code && has(`vagas.reading_code.${code}`) ? t(`vagas.reading_code.${code}` as EquipeKey) : null;

/** The reason and the law of each factor the rule vaga-v1 finds. */
export function factorWords(): Record<string, string> {
  return Object.fromEntries(
    PROTECTED_FACTORS.map((factor) => [factor, word(`vagas.factor.${factor}`, "error.failed")]),
  );
}

/** A line of a candidate's history, from its kind and its detail; who did it named when it was a person. */
export function eventWord(event: { kind: string; detail: Record<string, unknown>; by: string | null }): string {
  const by = event.by ?? t("vagas.event.someone");
  const detail = event.detail ?? {};
  switch (event.kind) {
    case "candidate.applied":
      return detail.source === "whatsapp" ? t("vagas.event.applied_whatsapp") : t("vagas.event.applied");
    case "candidate.added":
      return t("vagas.event.added", { by });
    case "candidate.from_bank":
      return t("vagas.event.from_bank", { by });
    case "candidate.read":
      return t("vagas.event.read");
    case "candidate.not_read":
      return t("vagas.event.not_read");
    case "candidate.moved":
      return t("vagas.event.moved", { by, stage: stageWord(String(detail.to ?? "")) });
    case "candidate.not_followed":
      return t("vagas.event.not_followed", { by });
    case "candidate.mark_corrected":
      return t("vagas.event.mark_corrected", { by });
    case "candidate.bank_left":
      return t("vagas.event.bank_left", { by });
    case "candidate.resume_from_conversation":
      return t("vagas.event.resume_from_conversation");
    default:
      return t("vagas.event.other");
  }
}

export function vacancyFormWords(): VacancyFormWords {
  return {
    title: t("vagas.form.title"),
    titleHint: t("vagas.form.title_hint"),
    bond: t("vagas.form.bond"),
    bondNone: t("vagas.form.bond_none"),
    bonds: Object.fromEntries(BONDS.map((b) => [b, vacancyBondWord(b)])) as Record<Bond, string>,
    costCenter: t("vagas.form.cost_center"),
    costCenterNone: t("vagas.form.cost_center_none"),
    about: t("vagas.form.about"),
    aboutHint: t("vagas.form.about_hint"),
    criteria: t("vagas.form.criteria"),
    criteriaHint: t("vagas.form.criteria_hint"),
    criterion: template("vagas.form.criterion") ?? "",
    addCriterion: t("vagas.form.add_criterion"),
    removeCriterion: template("vagas.form.remove_criterion") ?? "",
    criteriaFixed: t("vagas.form.criteria_fixed"),
    criteriaFull: t("vagas.form.criteria_full"),
    interviewers: t("vagas.form.interviewers"),
    interviewersHint: t("vagas.form.interviewers_hint"),
    save: t("vagas.form.save"),
    saving: t("vagas.form.saving"),
    factors: factorWords(),
    failed: t("error.failed"),
    errors: vagasRefusals(),
  };
}

export function candidatesBoardWords(): CandidatesBoardWords {
  return {
    board: boardWords(),
    reading: Object.fromEntries(READINGS.map((r) => [r, readingWord(r)])) as Record<Reading, string>,
    markAria: template("vagas.mark_aria") ?? "",
    marks: Object.fromEntries(MARK_STATES.map((m) => [m, markWord(m)])) as Record<MarkState, string>,
    open: template("vagas.card.open") ?? "",
    comments: template("vagas.card.comments") ?? "",
    commentsOne: t("vagas.card.comments_one"),
    bank: t("vagas.card.bank"),
    failed: t("error.failed"),
  };
}

export function candidateActWords(): CandidateActWords {
  return {
    correct: t("vagas.candidate.correct"),
    correctState: t("vagas.candidate.correct_state"),
    reason: t("vagas.candidate.reason"),
    correctSave: t("vagas.candidate.correct_save"),
    correctSaved: t("vagas.candidate.correct_saved"),
    marks: Object.fromEntries(MARK_STATES.map((m) => [m, markWord(m)])) as Record<MarkState, string>,
    commentLabel: t("vagas.candidate.comment_label"),
    commentSend: t("vagas.candidate.comment_send"),
    commentSent: t("vagas.candidate.comment_sent"),
    move: t("vagas.candidate.move"),
    moveSave: t("vagas.candidate.move_save"),
    moved: t("vagas.candidate.moved"),
    back: t("vagas.back"),
    working: t("vagas.working"),
    failed: t("error.failed"),
    errors: vagasRefusals(),
  };
}

export function addCandidateWords(): AddCandidateWords {
  return {
    how: t("vagas.add.how"),
    hows: {
      manual: t("vagas.add.how.manual"),
      indicacao: t("vagas.add.how.indicacao"),
      banco: t("vagas.add.how.banco"),
    },
    resume: t("vagas.add.resume"),
    resumeChoose: t("vagas.add.resume_choose"),
    resumeNone: t("vagas.add.resume_none"),
    resumeHint: t("vagas.add.resume_hint"),
    name: t("vagas.add.name"),
    email: t("vagas.add.email"),
    phone: t("vagas.add.phone"),
    bankPerson: t("vagas.add.bank_person"),
    bankChoose: t("vagas.add.bank_choose"),
    bankNone: t("vagas.add.bank_none"),
    save: t("vagas.add.save"),
    sending: t("vagas.add.sending"),
    saving: t("vagas.add.saving"),
    failed: t("error.failed"),
    errors: vagasRefusals(),
  };
}

/** The words of the vacancy's public page: the firm's, never the platform's ({firm} filled on the server). */
export function vacancyPageWords(firm: string) {
  const codes = [
    "name_invalid",
    "email_invalid",
    "phone_invalid",
    "file_invalid",
    "resume_missing",
    "type_not_allowed",
    "too_large",
    "already_applied",
    "too_many",
    "link_closed",
  ] as const;
  return {
    form: t("vagas.page.form"),
    name: t("vagas.page.name"),
    email: t("vagas.page.email"),
    phone: t("vagas.page.phone"),
    resume: t("vagas.page.resume"),
    resumeHint: t("vagas.page.resume_hint"),
    resumeChoose: t("vagas.page.resume_choose"),
    resumeChosen: template("vagas.page.resume_chosen") ?? "",
    bank: t("vagas.page.bank", { firm }),
    privacy: t("vagas.page.privacy"),
    send: t("vagas.page.send"),
    sending: t("vagas.page.sending"),
    sentTitle: t("vagas.page.sent_title"),
    sent: t("vagas.page.sent", { firm }),
    sentBank: t("vagas.page.sent_bank"),
    failed: t("vagas.page.error.failed"),
    errors: Object.fromEntries(codes.map((code) => [code, t(`vagas.page.error.${code}`)])) as Record<string, string>,
  };
}
