// The words of the bills (docs/PLANO.md F10; FI-023 to FI-040), said on the server from the books' catalog: each
// island's words, a bill's standing on a day, the one line of its reminders (cobranca-v1 reads the steps kept), its
// steps and its receipt. Pure but for the catalog.
import {
  reminderLine,
  skipReasonOf,
  stepStates,
  type KeptStep,
  type ReminderStep,
  type StepState,
} from "@onejur/rules/cobranca";
import { FINANCE_DOCUMENT_KINDS } from "@onejur/rules/documento-financeiro";
import type { BillsStanding } from "./contas-tipos.ts";
import type { BooksDocumentWords } from "./contas-documento.tsx";
import type { PayWords, ReminderWords, RenegotiateWords, SplitWords } from "./contas-acoes.tsx";
import type { ImportBillsWords } from "./contas-importar.tsx";
import type { NewBillWords } from "./contas-nova.tsx";
import type { PaymentInfoWords, RemindersSwitchWords } from "./contas-pagamento-form.tsx";
import { PIX_KINDS } from "./contas-pagamento.ts";
import type { CountWords } from "./contagem.ts";
import { money } from "./money.ts";
import { has, refusals, t, template, type FinanceiroKey } from "./words.ts";

const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
/** A day as the screens say it (dd/mm/aaaa). */
export const dayOf = (iso: string | null | undefined): string =>
  iso ? DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)) : "";

const raw = (key: string): string => template(key) ?? key;

/** What an import of old bills came to, each count with its singular: opened, already there, left out. */
export function importCounts(): { created: CountWords; exists: CountWords; refused: CountWords } {
  return {
    created: { one: raw("contas.import.done_created_one"), other: raw("contas.import.done_created") },
    exists: { one: raw("contas.import.done_exists_one"), other: raw("contas.import.done_exists") },
    refused: { one: raw("contas.import.done_refused_one"), other: raw("contas.import.done_refused") },
  };
}

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY_MS);

/** Where a bill stands on a day, in words, and whether it is late (red is only for what is late). */
export function standingOf(
  bill: { direction: "pay" | "receive"; status: string; due_on: string; paid_on: string | null },
  today: string,
): BillsStanding {
  if (bill.status === "paid") {
    return {
      text: t(bill.direction === "pay" ? "contas.standing.paid" : "contas.standing.received", {
        day: dayOf(bill.paid_on),
      }),
      late: false,
    };
  }
  if (bill.status !== "open") {
    const key = `contas.standing.${bill.status}`;
    return { text: has(key) ? t(key) : t("contas.standing.cancelled"), late: false };
  }
  const ahead = daysBetween(today, bill.due_on);
  if (ahead < 0) {
    const days = -ahead;
    return { text: days === 1 ? t("contas.standing.late_one") : t("contas.standing.late", { days }), late: true };
  }
  if (ahead === 0) return { text: t("contas.standing.today"), late: false };
  if (ahead === 1) return { text: t("contas.standing.tomorrow"), late: false };
  // The day itself is written beside the bill: its standing says how far it is, never the same day again.
  return { text: t("contas.standing.soon", { days: ahead }), late: false };
}

/** Why a step did not go, in words. */
export const skipWords = (reason: string | null): string => t(`contas.skip.${skipReasonOf(reason)}` as FinanceiroKey);

/** The one line of a bill to receive's reminders, or null (a bill to pay, or the firm's reminders off). */
export function reminderLineWords(
  bill: {
    direction: "pay" | "receive";
    status: string;
    due_on: string;
    rest: number;
    off_reason: string | null;
  },
  steps: readonly KeptStep[],
  today: string,
  on: boolean,
  hasClient: boolean,
): { text: string; tone: "primary" | "warning" | "success" | "neutral" } | null {
  const line = reminderLine(
    {
      direction: bill.direction,
      status: bill.status,
      dueOn: bill.due_on.slice(0, 10),
      restCents: bill.rest,
      off: bill.off_reason !== null,
      offReason: bill.off_reason,
    },
    steps,
    today,
    on,
    hasClient,
  );
  if (!line) return null;
  switch (line.kind) {
    case "off":
      return { text: t("contas.line.off", { reason: line.reason }), tone: "neutral" };
    case "no_client":
      return { text: t("contas.line.no_client"), tone: "warning" };
    case "stopped_by_payment":
      return { text: t("contas.line.stopped_by_payment"), tone: "success" };
    case "ended":
      return {
        text: t(line.told ? "contas.line.ended_told" : "contas.line.ended_quiet", { day: dayOf(line.at) }),
        tone: "warning",
      };
    case "skipped":
      return {
        text: line.nextDay
          ? t("contas.line.skipped_next", { reason: skipWords(line.reason), day: dayOf(line.nextDay) })
          : t("contas.line.skipped", { reason: skipWords(line.reason) }),
        tone: "warning",
      };
    case "sent":
      return {
        text: line.nextDay
          ? t("contas.line.sent_next", { day: dayOf(line.at), next: dayOf(line.nextDay) })
          : t("contas.line.sent", { day: dayOf(line.at) }),
        tone: "primary",
      };
    case "first":
      return { text: t("contas.line.first", { day: dayOf(line.day) }), tone: "primary" };
  }
}

/** Each step of a bill's reminders, in words. */
export function stepsWords(
  bill: { direction: "pay" | "receive"; status: string; due_on: string; rest: number; off: boolean },
  steps: readonly KeptStep[],
  today: string,
  on: boolean,
  hasClient: boolean,
): { step: ReminderStep; label: string; state: string; tone: "primary" | "warning" | "success" | "neutral" }[] {
  const states = stepStates(
    {
      direction: bill.direction,
      status: bill.status,
      dueOn: bill.due_on.slice(0, 10),
      restCents: bill.rest,
      off: bill.off,
    },
    steps,
    today,
    on,
    hasClient,
  );
  const said = (state: StepState): { text: string; tone: "primary" | "warning" | "success" | "neutral" } => {
    switch (state.kind) {
      case "sent":
        return { text: t("contas.step_state.sent", { day: dayOf(state.at) }), tone: "success" };
      case "told":
        return { text: t("contas.step_state.told", { day: dayOf(state.at) }), tone: "success" };
      case "skipped":
        return { text: t("contas.step_state.skipped", { reason: skipWords(state.reason) }), tone: "warning" };
      case "coming":
        return { text: t("contas.step_state.coming", { day: dayOf(state.day) }), tone: "primary" };
      case "waits_client":
        return { text: t("contas.step_state.waits_client", { day: dayOf(state.day) }), tone: "warning" };
      default:
        return { text: t("contas.step_state.none"), tone: "neutral" };
    }
  };
  return (["before", "due", "after"] as const).map((step) => {
    const words = said(states[step]);
    return { step, label: t(`contas.step.${step}` as FinanceiroKey), state: words.text, tone: words.tone };
  });
}

/** A bill's receipt to the client, in words. */
export const receiptWords = (receipt: string | null): string | null =>
  receipt && has(`contas.receipt.${receipt}`) ? t(`contas.receipt.${receipt}` as FinanceiroKey) : null;

/** The words of the document island, for a bill or an entry. */
export function booksDocumentWords(): BooksDocumentWords {
  return {
    choose: t("contas.doc.choose"),
    lead: t("contas.doc.lead"),
    sending: t("contas.doc.sending"),
    reading: t("contas.doc.reading"),
    slow: t("contas.doc.slow"),
    failed: t("contas.doc.failed"),
    errors: refusals(),
    read: raw("contas.doc.read"),
    kinds: Object.fromEntries(
      FINANCE_DOCUMENT_KINDS.map((kind) => [kind, t(`contas.doc.kind.${kind}` as FinanceiroKey)]),
    ),
    lineFailed: t("contas.doc.line_failed"),
    notLegible: t("contas.doc.not_legible"),
  };
}

export function newBillWords(): NewBillWords {
  return {
    direction: t("contas.new.direction"),
    directions: { pay: t("contas.new.directions.pay"), receive: t("contas.new.directions.receive") },
    ways: {
      document: t("contas.new.way.document"),
      line: t("contas.new.way.line"),
      hand: t("contas.new.way.hand"),
    },
    line: t("contas.new.line"),
    lineHint: t("contas.new.line_hint"),
    lineOk: t("contas.new.line_ok"),
    lineWrong: t("contas.new.line_wrong"),
    counterparty: { pay: t("contas.new.counterparty.pay"), receive: t("contas.new.counterparty.receive") },
    description: t("contas.new.description"),
    cents: t("contas.new.cents"),
    due: t("contas.new.due"),
    competence: t("contas.new.competence"),
    competenceHint: t("contas.new.competence_hint"),
    category: t("contas.new.category"),
    center: t("contas.new.center"),
    none: t("contas.new.none"),
    repeat: t("contas.new.repeat"),
    repeatHint: t("contas.new.repeat_hint"),
    readMark: t("contas.new.read_mark"),
    save: t("contas.new.save"),
    saving: t("contas.new.saving"),
    errors: refusals(),
    failed: t("error.failed"),
    document: booksDocumentWords(),
  };
}

const common = () => ({ saving: t("contas.new.saving"), failed: t("error.failed"), errors: refusals() });

export function payWords(): PayWords {
  return {
    ...common(),
    account: t("contas.pay.account"),
    day: t("contas.pay.day"),
    cents: t("contas.pay.cents"),
    way: t("contas.pay.way"),
    ways: {
      whole: t("contas.pay.way.whole"),
      part: t("contas.pay.way.part"),
      discount: t("contas.pay.way.discount"),
    },
    category: t("contas.new.category"),
    above: raw("contas.pay.above"),
    fine: t("contas.pay.fine"),
    interest: t("contas.pay.interest"),
    byContract: t("contas.pay.by_contract"),
    discount: raw("contas.pay.discount"),
    save: t("contas.pay.save"),
    saved: t("contas.pay.saved"),
  };
}

export function splitWords(): SplitWords {
  return {
    ...common(),
    fine: t("contas.pay.fine"),
    interest: t("contas.pay.interest"),
    total: raw("contas.split.total"),
    save: t("contas.split.save"),
    saved: t("contas.split.saved"),
  };
}

export function renegotiateWords(): RenegotiateWords {
  return {
    ...common(),
    parts: t("contas.renegotiate.parts"),
    first: t("contas.renegotiate.first"),
    preview: t("contas.renegotiate.preview"),
    part: raw("contas.renegotiate.part"),
    reason: t("contas.renegotiate.reason"),
    save: t("contas.renegotiate.save"),
    saved: t("contas.renegotiate.saved"),
  };
}

export function reminderWords(): ReminderWords {
  return {
    ...common(),
    proposal: raw("contas.reminder_form.proposal"),
    confirm: t("contas.reminder_form.confirm"),
    choose: t("contas.reminder_form.choose"),
    chosen: t("contas.reminder_form.chosen"),
    caseClient: t("contas.reminder_form.case_client"),
    link: t("contas.reminder_form.link"),
    linkHint: t("contas.reminder_form.link_hint"),
    saveLink: t("contas.reminder_form.save_link"),
    offReason: t("contas.reminder_form.off_reason"),
    offSave: t("contas.reminder_form.off_save"),
    on: t("contas.reminder_form.on"),
    saved: t("contas.reminder_form.saved"),
    search: t("contas.reminder_form.search"),
    searchAct: t("contas.search"),
    noneFound: t("contas.reminder_form.none_found"),
  };
}

export function importBillsWords(): ImportBillsWords {
  return {
    file: t("contas.import.file"),
    fileChoice: { choose: t("import.file_choose"), none: t("import.file_none") },
    fileHint: t("contas.import.file_hint"),
    way: t("contas.import.way"),
    ways: { pay: t("contas.new.directions.pay"), receive: t("contas.new.directions.receive") },
    wayHint: t("contas.import.way_hint"),
    wayChoose: t("contas.import.way_choose"),
    brings: t("contas.import.brings"),
    pay: raw("contas.import.pay"),
    receive: raw("contas.import.receive"),
    withCase: raw("contas.import.with_case"),
    late: { one: raw("contas.import.late_one"), other: raw("contas.import.late") },
    refused: { one: raw("contas.import.refused_one"), other: raw("contas.import.refused") },
    refusedLine: raw("contas.import.refused_line"),
    lineProblems: {
      no_value: t("contas.import.line_problem.no_value"),
      value_not_positive: t("contas.import.line_problem.value_not_positive"),
      no_due: t("contas.import.line_problem.no_due"),
      due_not_understood: t("contas.import.line_problem.due_not_understood"),
      no_direction: t("contas.import.line_problem.no_direction"),
      no_counterparty: t("contas.import.line_problem.no_counterparty"),
    },
    send: t("contas.import.send"),
    sending: t("contas.import.sending"),
    done: importCounts(),
    problems: Object.fromEntries(
      ["too_large", "unreadable", "pdf", "spreadsheet", "no_lines", "columns_unknown"].map((code) => [
        code,
        t(`contas.import.problem.${code}` as FinanceiroKey),
      ]),
    ),
    errors: refusals(),
    failed: t("error.failed"),
  };
}

export function paymentInfoWords(): PaymentInfoWords {
  return {
    kind: t("contas.pay_info.kind"),
    kinds: Object.fromEntries(
      PIX_KINDS.map((kind) => [kind, t(`contas.pay_info.kinds.${kind}` as FinanceiroKey)]),
    ) as Record<(typeof PIX_KINDS)[number], string>,
    none: t("contas.pay_info.none"),
    key: t("contas.pay_info.key"),
    beneficiary: t("contas.pay_info.beneficiary"),
    beneficiaryHint: t("contas.pay_info.beneficiary_hint"),
    link: t("contas.pay_info.link"),
    linkHint: t("contas.pay_info.link_hint"),
    save: t("contas.pay_info.save"),
    saving: t("contas.new.saving"),
    saved: t("contas.pay_info.saved"),
    errors: refusals(),
    failed: t("error.failed"),
  };
}

export function remindersSwitchWords(): RemindersSwitchWords {
  return {
    turnOn: t("contas.reminders.turn_on"),
    turnOff: t("contas.reminders.turn_off"),
    confirmTitle: t("contas.reminders.confirm_title"),
    confirmLine: t("contas.reminders.confirm_line"),
    back: t("open.back"),
    saidOn: t("contas.reminders.said_on"),
    saidOff: t("contas.reminders.said_off"),
    saving: t("contas.new.saving"),
    errors: refusals(),
    failed: t("error.failed"),
  };
}

/** What the attendance screen says in place of a reminder's text to who does not read the books (FI-039). */
export const reminderHiddenWords = (): string => t("contas.reminder_hidden");

/** Money as the bills' screens say it. */
export const amount = (cents: number | string | null | undefined): string => money(Number(cents ?? 0));
