// The words of the filing's acts and states (parity TB-087, TB-088, TB-098), from the courts' catalog: the queue, the
// setups' step "Como você protocola" and the settings' card "Protocolo nos tribunais" say a way, a court login and the
// extension the same way, each from this one place.
import {
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type QueueSystem,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { shownDay } from "../../../../ui/time.ts";
import type { QueueWords } from "./queue-acts.tsx";

const k = (key: string, values?: Record<string, string | number>) => t(key as TribunaisKey, values);

const ERRORS = [
  "not_allowed",
  "not_in_visit",
  "way_unknown",
  "way_not_allowed",
  "way_not_here",
  "system_unknown",
  "way_is_hand",
  "way_not_ready",
  "batch_empty",
  "batch_not_ready",
  "batch_not_found",
  "factor_required",
  "court_login_missing",
  "batch_not_asking",
  "code_invalid",
  "submission_not_found",
  "submission_not_held",
  "submission_not_unknown",
  "extension_not_linked",
  "link_not_found",
  "filing_risk_unaware",
];

export function queueWords(): QueueWords {
  return {
    ways: { browser: k("queue.way.browser"), extension: k("queue.way.extension"), hand: k("queue.way.hand") },
    waysShort: { browser: k("ways.short.browser"), extension: k("ways.short.extension"), hand: k("ways.short.hand") },
    waySave: k("queue.way_choose"),
    waySaved: k("queue.way_saved"),
    way: k("queue.way"),
    wayChange: k("queue.way_change"),
    wayKeep: k("queue.way_keep"),
    approve: k("queue.approve", { count: "{count}" }),
    approved: k("queue.approved"),
    risk: {
      title: k("risk.title"),
      screen: k("risk.screen"),
      court: k("risk.court"),
      firm: k("risk.firm"),
      lawyer: k("risk.lawyer"),
      awareFirm: k("risk.aware_firm"),
      awareLawyer: k("risk.aware_lawyer"),
      awareBoth: k("risk.aware_both"),
    },
    approveAsk: k("queue.approve_ask"),
    approveLine: k("queue.approve_line", { cases: "{cases}" }),
    approvedTitle: k("queue.approved_title"),
    approvedLine: k("queue.approved_line"),
    approvedLearning: k("queue.approved_learning"),
    firmSave: k("ways.save"),
    firmSaved: k("ways.saved"),
    stop: k("queue.batch_stop"),
    stopped: k("queue.batch_stopped"),
    loginUser: k("login.user"),
    loginPassword: k("login.password"),
    loginGive: k("login.give"),
    loginGiven: k("login.given"),
    loginEnd: k("login.end"),
    loginEnded: k("login.ended"),
    cpf: k("cloud.cpf"),
    cpfInvalid: k("cloud.cpf_invalid"),
    cpfSave: k("cloud.cpf_save"),
    cpfSaved: k("cloud.cpf_saved"),
    psc: k("cloud.psc"),
    authorize: k("cloud.authorize"),
    authorizing: k("cloud.authorizing"),
    code: k("batch.code"),
    codeSend: k("batch.code_send"),
    codeSent: k("batch.code_sent"),
    confirmHeld: k("batch.confirm"),
    confirmHeldAsk: k("batch.confirm_ask"),
    confirmHeldLine: k("batch.confirm_line"),
    confirmedHeld: k("batch.confirmed"),
    notFiled: k("unknown.not_filed"),
    notFiledAsk: k("unknown.not_filed_ask"),
    notFiledLine: k("unknown.not_filed_line"),
    notFiledConfirm: k("unknown.not_filed_confirm"),
    notFiledSaid: k("unknown.not_filed_said"),
    linkShow: k("extension.show"),
    linkCode: k("extension.code", { hour: "{hour}" }),
    linkEnd: k("extension.end"),
    linkEnded: k("extension.ended"),
    saidAt: k("queue.said_at", { hour: "{hour}" }),
    back: k("acts.back"),
    confirm: k("outcome.confirm"),
    working: k("acts.working"),
    busy: {
      approve: k("acts.approving"),
      stop: k("acts.stopping"),
      code: k("acts.code_sending"),
      confirm: k("acts.confirming"),
      mark: k("acts.marking"),
      linkShow: k("acts.link_making"),
      linkEnd: k("acts.unlinking"),
      loginGive: k("acts.sealing"),
      loginEnd: k("acts.erasing"),
      cpf: k("acts.declaring"),
    },
    failed: k("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
}

/** Where the person's court login stands in a system, as a state only: never the login itself. */
export function loginLineOf(login: QueueSystem["login"]): string {
  if (login?.status === "connected") {
    return login.check === "verified" && login.checked_at
      ? k("login.verified", { day: shownDay(login.checked_at) })
      : k("login.checking");
  }
  if (login?.check === "refused" || login?.check === "blocked") return k(`login.${login.check}`);
  if (login?.status === "error" || login?.status === "expired") return k("login.refused");
  return k("login.none");
}

/** Where the person's extension stands: linked, with when and which version, or not yet. */
export function extensionLineOf(extension: { linked_at: string; version: string | null } | null): string {
  return extension
    ? k("extension.linked", { day: shownDay(extension.linked_at), version: extension.version ?? "" })
    : k("extension.none");
}

/** Where the person's cloud signature stands (custody 1): in force until a day, or what is still to give. */
export function cloudLineOf(
  cloud: { status: string; expires_at: string | null; provider: string } | null,
  cpf: string | null,
): string {
  if (cloud?.status === "connected" && cloud.expires_at) {
    return k("cloud.live", { provider: cloud.provider, day: shownDay(cloud.expires_at) });
  }
  return cpf ? k("cloud.none_with_cpf", { cpf }) : k("cloud.none");
}
