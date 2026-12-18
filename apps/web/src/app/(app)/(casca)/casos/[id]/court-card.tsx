// What the case has of the court (parity TB-032, TB-046): the deadlines of its lawsuits, open ones by their day, with a
// new one written for a lawsuit in court; and the publications the DJEN brought of them, newest first, with what
// OneJur read and the acts. A case with no lawsuit in court yet says what will come. Since the review of 2026-12-17:
// the filing is a card of its own (the Ação tab) that says whose turn it is as the batch goes and asks the court's
// code or the first filing's confirmation in place (caso-7); each card fails on its own, by its own title (caso-26);
// a publication is a closed row with its state, the head counting what owes awareness (caso-14); a hearing whose
// client a notice cannot reach says so on its head (caso-15); and the room is entered by a link of words (caso-30).
import {
  ClockIcon,
  DotsThreeVerticalIcon,
  GavelIcon,
  NewspaperIcon,
  PackageIcon,
  PaperPlaneRightIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { cache, type ReactNode } from "react";
import {
  courtDay,
  courtWeekday,
  readCaseCourt,
  tribunaisHas as has,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type FilingRow,
  type FilingTerm,
  type HearingRow,
  type SessionRow,
  type TribunaisKey,
} from "../../../../../domains/tribunais/index.ts";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { StateLine, type StateTone } from "../../../../../ui/state-line.tsx";
import { DeadlineItem, deadlineActsWords } from "../../prazos/deadline-item.tsx";
import { popProposalsFor } from "../../tarefas/proposals.tsx";
import { PublicationItem, publicationActsWords } from "../../publicacoes/publication-item.tsx";
import { DeadlineForm, type DeadlineFormWords } from "./deadline-form.tsx";
import { AskHistory, CourseActs, DecidePath, FactActs, ReopenCase, type FactWords } from "./fact-acts.tsx";
import { FilingActs, type FilingWords } from "./filing-acts.tsx";
import { Approve, BatchCode, ConfirmHeld, MyWay, NotFiled, StopBatch } from "../../protocolo/queue-acts.tsx";
import { queueWords } from "../../protocolo/queue-words.ts";
import { offeredWays } from "../../protocolo/ways.ts";
import {
  HearingActs,
  HearingForm,
  SessionForm,
  SessionOral,
  type HearingWords,
  type SessionWords,
} from "./hearing-acts.tsx";

const FORM_ERRORS = [
  "not_allowed",
  "not_in_visit",
  "deadline_days",
  "deadline_title",
  "start_day",
  "act_unknown",
  "lawsuit_not_found",
];

function formWords(): DeadlineFormWords {
  return {
    open: t("court.new_deadline"),
    lawsuit: t("court.lawsuit"),
    act: t("court.act"),
    actOther: t("court.act_other"),
    title: t("court.title_field"),
    days: t("court.days"),
    counting: t("court.counting"),
    business: t("counting.business"),
    calendar: t("counting.calendar"),
    startOn: t("court.start_on"),
    startHint: t("court.start_hint"),
    save: t("court.save"),
    saving: t("court.saving"),
    saved: t("court.saved"),
    back: t("acts.back"),
    failed: t("error.failed"),
    errors: Object.fromEntries(FORM_ERRORS.map((code) => [code, refusal(code)])),
  };
}

const HEARING_ERRORS = [
  "not_allowed",
  "not_in_visit",
  "hearing_when",
  "hearing_where",
  "hearing_link",
  "hearing_kind",
  "hearing_zone",
  "hearing_not_found",
  "hearing_closed",
  "hearing_not_yet",
  "hearing_result",
  "settlement_due",
  "attendee_contact",
  "attendee_one",
  "cancel_reason",
  "session_when",
  "session_not_found",
  "lawsuit_not_found",
];

const k = (key: string) => t(key as TribunaisKey);

function hearingWords(): HearingWords {
  return {
    newHearing: k("hearing.new"),
    lawsuit: k("court.lawsuit"),
    edit: k("hearing.edit"),
    kind: k("hearing.kind"),
    kinds: {
      conciliacao: k("hearing.kind.conciliacao"),
      instrucao: k("hearing.kind.instrucao"),
      una: k("hearing.kind.una"),
      outra: k("hearing.kind.outra"),
    },
    day: k("hearing.day"),
    time: k("hearing.time"),
    mode: k("hearing.mode"),
    modes: {
      presencial: k("hearing.mode.presencial"),
      videoconferencia: k("hearing.mode.videoconferencia"),
      hibrida: k("hearing.mode.hibrida"),
    },
    place: k("hearing.place"),
    link: k("hearing.link"),
    save: k("hearing.save"),
    saved: k("hearing.saved"),
    who: k("hearing.who"),
    whoTeam: k("hearing.who_team"),
    whoList: k("hearing.who_list"),
    whoNew: k("hearing.who_new"),
    whoName: k("hearing.who_name"),
    whoPhone: k("hearing.who_phone"),
    whoSave: k("hearing.who_save"),
    whoSaved: k("hearing.who_saved"),
    result: k("hearing.result"),
    results: {
      acordo: k("hearing.result.acordo"),
      sem_acordo: k("hearing.result.sem_acordo"),
      instrucao: k("hearing.result.instrucao"),
      sentenca: k("hearing.result.sentenca"),
      outro: k("hearing.result.outro"),
    },
    resultNote: k("hearing.result_note"),
    settlementValue: k("hearing.settlement_value"),
    settlementDue: k("hearing.settlement_due"),
    resultSave: k("hearing.result_save"),
    resultSaved: k("hearing.result_saved"),
    cancel: k("hearing.cancel"),
    cancelReason: k("hearing.cancel_reason"),
    cancelSave: k("hearing.cancel_save"),
    cancelSaved: k("hearing.cancel_saved"),
    menu: k("hearing.menu"),
    working: k("acts.working"),
    back: k("acts.back"),
    failed: k("error.failed"),
    errors: Object.fromEntries(HEARING_ERRORS.map((code) => [code, refusal(code)])),
  };
}

function sessionWords(): SessionWords {
  return {
    registered: k("session.oral.registered"),
    declined: k("session.oral.declined"),
    registeredSaved: k("session.registered_saved"),
    declinedSaved: k("session.declined_saved"),
    newSession: k("session.new"),
    kind: k("session.kind"),
    kinds: { virtual: k("session.kind.virtual"), presencial: k("session.kind.presencial") },
    day: k("session.day"),
    hour: k("session.hour"),
    pauta: k("session.pauta"),
    save: k("session.save"),
    saved: k("session.saved"),
    working: k("acts.working"),
    back: k("acts.back"),
    failed: k("error.failed"),
    errors: Object.fromEntries(HEARING_ERRORS.map((code) => [code, refusal(code)])),
  };
}

const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

function Hearing({
  caseId,
  h,
  writes,
  team,
  contacts,
  lawsuits,
}: {
  caseId: string;
  h: HearingRow;
  writes: boolean;
  team: { id: string; name: string | null }[];
  contacts: { id: string; name: string }[];
  lawsuits: { id: string; label: string }[];
}) {
  const words = hearingWords();
  const unnotified = h.status === "scheduled" && !h.past && Boolean(h.unnotified);
  const zone =
    h.zone !== "America/Sao_Paulo"
      ? ` ${k("hearing.zone").replace("{zone}", h.zone.split("/")[1]?.replace("_", " ") ?? "")}`
      : "";
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-b py-3 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <Chip
          tone={
            h.status === "scheduled" ? (h.past ? "warning" : "primary") : h.status === "held" ? "success" : "neutral"
          }
        >
          {t("hearing.at", { day: courtWeekday(h.day), time: h.time })}
          {zone}
        </Chip>
        <span className="text-text-primary text-sm font-bold">{k(`hearing.kind.${h.kind}`)}</span>
        <span className="text-text-secondary-dark text-sm">{k(`hearing.mode.${h.mode}`)}</span>
        {unnotified ? <Chip tone="error">{k("hearing.unnotified")}</Chip> : null}
      </span>
      {unnotified ? (
        <span className="flex flex-col gap-1 text-sm">
          <span className="text-text-primary">{k("hearing.unnotified_line")}</span>
          <a href="#avisos" className="text-primary font-semibold">
            {k("hearing.unnotified_go")}
          </a>
        </span>
      ) : null}
      {h.place ? <span className="text-text-secondary-dark text-sm">{h.place}</span> : null}
      {h.link ? (
        <a className="text-primary text-sm font-semibold" href={h.link} target="_blank" rel="noreferrer">
          {k("hearing.join")}
        </a>
      ) : null}
      <span className="text-text-secondary-dark text-sm">
        {h.attendee
          ? h.attendee_alone
            ? t("hearing.attendee_alone", { name: h.attendee })
            : t("hearing.attendee", { name: h.attendee })
          : k("hearing.attendee_none")}
      </span>
      {h.origin === "publication" ? (
        <span className="text-text-muted text-xs">{k("hearing.from_publication")}</span>
      ) : null}
      {h.status === "held" && h.result ? (
        <span className="text-text-primary text-sm font-semibold">
          {k(`hearing.result.${h.result}`)}
          {h.result === "acordo" && h.settlement_cents && h.settlement_due_on
            ? ` · ${t("hearing.settlement", { value: money(h.settlement_cents), day: courtDay(h.settlement_due_on) })}`
            : ""}
        </span>
      ) : null}
      {h.result_note ? <p className="text-text-secondary-dark m-0 text-sm">{h.result_note}</p> : null}
      {h.status === "cancelled" ? (
        <span className="text-text-secondary-dark text-sm">
          {t("hearing.cancelled", { reason: h.cancel_reason ?? "" })}
        </span>
      ) : null}
      {h.status === "scheduled" && h.brief ? <Brief brief={h.brief} /> : null}
      {writes && h.status === "scheduled" ? (
        <>
          <HearingActs
            caseId={caseId}
            hearing={h.id}
            past={h.past}
            team={team}
            contacts={contacts}
            menuIcon={<DotsThreeVerticalIcon size={20} aria-hidden />}
            words={words}
          />
          {!h.past ? (
            <HearingForm
              caseId={caseId}
              lawsuits={lawsuits}
              hearing={{
                lawsuit: h.lawsuit_id,
                hearing: h.id,
                kind: h.kind,
                day: h.day,
                time: h.time,
                mode: h.mode,
                place: h.place ?? "",
                link: h.link ?? "",
              }}
              words={words}
            />
          ) : null}
        </>
      ) : null}
    </li>
  );
}

/** The guide OneJur wrote for who goes to a hearing (TB-051), opened on request, said as OneJur's, which may err. */
function Brief({ brief }: { brief: NonNullable<HearingRow["brief"]> }) {
  if (brief.state === "failed" || !brief.output) {
    return <span className="text-text-secondary-dark text-xs">{k("brief.failed")}</span>;
  }
  const b = brief.output;
  const list = (title: string, items: string[]) =>
    items.length > 0 ? (
      <section className="flex flex-col gap-1">
        <h4 className="text-text-primary m-0 text-sm font-semibold">{title}</h4>
        <ul className="text-text-secondary-dark m-0 flex list-disc flex-col gap-1 pl-5">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </section>
    ) : null;
  return (
    <details className="text-sm">
      <summary className="text-primary cursor-pointer font-semibold">{k("brief.title")}</summary>
      <div className="mt-2 flex flex-col gap-3">
        {b.resumo ? <p className="text-text-primary m-0">{b.resumo}</p> : null}
        {list(
          k("brief.strong"),
          (b.pontos_fortes ?? []).map((p) => `${p.ponto} (${p.prova})`),
        )}
        {list(
          k("brief.defences"),
          (b.alegacoes_da_re ?? []).map((a) => `${a.alegacao}: ${a.resposta} (${a.prova})`),
        )}
        {list(
          k("brief.client"),
          (b.perguntas_ao_cliente ?? []).map((q) => `${q.pergunta} ${q.resposta_pelo_caso}`),
        )}
        {list(k("brief.lawyer"), b.perguntas_do_advogado ?? [])}
        {list(
          k("brief.attention"),
          (b.pontos_de_atencao ?? []).map((p) => `${p.ponto}: ${p.como_tratar}`),
        )}
        {b.acordo ? list(k("brief.settlement"), [b.acordo]) : null}
        <span className="text-text-muted text-xs">{k("brief.may_err")}</span>
      </div>
    </details>
  );
}

function Session({ caseId, s, writes }: { caseId: string; s: SessionRow; writes: boolean }) {
  const failure = s.limit_failure
    ? has(`session.limit_failure.${s.limit_failure}`)
      ? k(`session.limit_failure.${s.limit_failure}`)
      : k("session.limit_failure.other")
    : null;
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-b py-3 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <Chip tone="info">
          {courtWeekday(s.session_on)}
          {s.session_hour ? ` · ${s.session_hour}` : ""}
        </Chip>
        <span className="text-text-primary text-sm font-bold">{k(`session.kind.${s.session_kind}`)}</span>
        {s.oral !== "pending" ? <Chip tone="success">{k(`session.oral.${s.oral}`)}</Chip> : null}
      </span>
      {s.limit_on ? (
        <span
          className={
            s.oral === "pending" ? "text-text-primary text-sm font-semibold" : "text-text-secondary-dark text-sm"
          }
        >
          {s.limit_hour
            ? t("session.limit_hour", { day: courtDay(s.limit_on), hour: s.limit_hour })
            : t("session.limit", { day: courtDay(s.limit_on) })}
          {s.limit_basis ? ` · ${s.limit_basis}` : ""}
        </span>
      ) : failure ? (
        <span className="text-text-primary text-sm">{failure}</span>
      ) : (
        <span className="text-text-secondary-dark text-sm">{k("session.limit_counting")}</span>
      )}
      {writes && s.oral === "pending" ? <SessionOral caseId={caseId} session={s.id} words={sessionWords()} /> : null}
    </li>
  );
}

const FILING_ERRORS = [
  "not_allowed",
  "not_signer",
  "nothing_to_sign",
  "cloud_signature_missing",
  "package_not_found",
  "not_in_visit",
  "lawsuit_not_found",
  "package_not_now",
  "lawsuit_not_planned",
  "receipt_number",
  "receipt_court",
  "receipt_number_taken",
  "receipt_day",
  "receipt_day_before",
];

function filingWords(): FilingWords {
  return {
    request: k("filing.request"),
    rebuild: k("filing.rebuild"),
    sign: k("filing.sign_ask"),
    signAsked: k("filing.sign_asked_said"),
    requested: k("filing.requested"),
    receiptOpen: k("filing.receipt_open"),
    number: k("filing.receipt_number"),
    day: k("filing.receipt_day"),
    before: k("filing.receipt_before_check"),
    save: k("filing.receipt_save"),
    saved: k("filing.receipt_saved"),
    working: k("acts.working"),
    back: k("acts.back"),
    failed: k("error.failed"),
    errors: Object.fromEntries(FILING_ERRORS.map((code) => [code, refusal(code)])),
  };
}

/** Whose turn it is in the filing of a package, as its newest filing and its batch go (caso-7), with the act asked. */
function Turn({ f }: { f: FilingRow }) {
  const s = f.sending;
  if (!s || f.status !== "planned") return null;
  const words = queueWords();
  const lawyer = s.lawyer ?? "";
  if (s.state === "unknown" && !f.receipt) {
    return (
      <div className="flex flex-col gap-2">
        <StateLine tone="attention" doing={k("filing.turn.unknown")} />
        {s.mine ? <NotFiled submission={s.id} words={words} /> : null}
      </div>
    );
  }
  if (s.state === "reserved" || s.state === "sending") {
    let line: { tone: "doing" | "attention" | "waiting"; words: string };
    let act: ReactNode = null;
    if (s.held) {
      line = s.mine
        ? { tone: "attention", words: k("filing.turn.held") }
        : { tone: "waiting", words: t("filing.turn.held_other", { lawyer }) };
      act = (
        <>
          {s.summary_file ? (
            <a
              className="text-primary text-sm font-semibold"
              href={`/api/arquivos/${s.summary_file}`}
              target="_blank"
              rel="noreferrer"
            >
              {k("batch.summary")}
            </a>
          ) : null}
          {s.mine ? <ConfirmHeld submission={s.id} words={words} /> : null}
        </>
      );
    } else if (s.waiting_for === "code") {
      line = s.mine
        ? { tone: "attention", words: k(`batch.code_asked_${s.code_kind ?? "app"}`) }
        : { tone: "waiting", words: t("filing.turn.code_other", { lawyer }) };
      act = s.mine && s.batch ? <BatchCode batch={s.batch} words={words} /> : null;
    } else if (s.batch_status === "approved") {
      line = { tone: "doing", words: t("filing.turn.approved", { lawyer }) };
    } else if (s.turn === "court") {
      line = { tone: "doing", words: k("filing.turn.court") };
    } else {
      line = { tone: "doing", words: k("filing.turn.platform") };
    }
    return (
      <div className="flex flex-col gap-2">
        <StateLine tone={line.tone} doing={line.words} />
        {act}
        {s.mine && s.batch ? <StopBatch batch={s.batch} words={words} /> : null}
      </div>
    );
  }
  if (s.state === "released" && s.batch_status === "stopped" && s.stopped_reason !== "lawyer_stopped") {
    const reason = s.stopped_reason ? `batch.reason.${s.stopped_reason}` : null;
    return <StateLine tone="waiting" doing={reason && has(reason) ? k(reason) : k("filing.turn.stopped")} />;
  }
  if (s.state === "refused" || s.state === "failed") {
    return <StateLine tone="failed" doing={k("filing.turn.refused")} />;
  }
  return null;
}

/** Whether a filing of the package may be at the court or on its way there now. */
function inCourse(f: FilingRow): boolean {
  const s = f.sending;
  return Boolean(s && (s.state === "reserved" || s.state === "sending" || (s.state === "unknown" && !f.receipt)));
}

/** Whether OneJur cannot read the filing's receipt itself: by hand, or a batch that stopped or was not read. */
function receiptByHand(f: FilingRow): boolean {
  const s = f.sending;
  if (f.my_way === "hand") return true;
  if (!s) return false;
  return s.state === "unknown" || (s.state === "released" && s.batch_status === "stopped");
}

/** The lawyer's way in this lawsuit's system and, the package ready, the filing itself, answered here (TB-085). */
function WayHere({ f, ready, term }: { f: FilingRow; ready: boolean; term: FilingTerm | null }) {
  if (!f.system_key) return null;
  const words = queueWords();
  const testCourt = f.my_way === "test_court";
  const channel = f.my_way === "mni";
  const current = f.my_way === "test_court" || f.my_way === "mni" ? "hand" : f.my_way;
  const offered = offeredWays({ screenWays: f.screen_ways }, f.firm_ways);
  // The way is said once: as the field, where there is a choice; else as a line, with why it cannot change here (the
  // system not filed on its screen yet, or the firm keeping only the hand), never a list of one option.
  const choice = !testCourt && !channel && offered.length > 1;
  const onlyHand = !testCourt && !channel && !choice;
  return (
    <div className="flex flex-col gap-2">
      {choice ? null : (
        <span className="text-text-primary text-sm">
          {k("queue.way")}: <strong>{k(`queue.way.${f.my_way}`)}</strong>
        </span>
      )}
      {channel ? <span className="text-text-secondary-dark text-sm">{k("queue.mni_line")}</span> : null}
      {onlyHand && f.screen_ways.length === 0 ? (
        <span className="text-text-secondary-dark text-sm">{k("queue.way_only_hand_system")}</span>
      ) : null}
      {onlyHand && f.screen_ways.length > 0 ? (
        <span className="text-text-secondary-dark text-sm">
          {k("queue.way_only_hand_firm")}{" "}
          <Link className="text-primary font-semibold" href="/settings/atuacao">
            {k("queue.way_only_hand_firm_go")}
          </Link>
        </span>
      ) : null}
      {choice ? (
        <MyWay court={f.court} system={f.system_key} current={current} offered={offered} term={term} words={words} />
      ) : null}
      {f.screen_reading && f.screen_ways.length > 0 ? (
        <span className="text-text-secondary-dark text-sm">{k("queue.way_rules_unread")}</span>
      ) : null}
      {ready && f.package && f.my_way !== "hand" ? (
        <Approve
          court={f.court}
          system={f.system_key}
          packages={[{ id: f.package.id, label: t("filing.lawsuit", { court: f.court, system: f.system_key }) }]}
          words={words}
        />
      ) : null}
    </div>
  );
}

/** Where a lawsuit still to file stands, as one state: the line of the next step and, alone in its card, the head. */
function filingState(f: FilingRow): { tone: StateTone; label: string } | null {
  const pkg = f.package;
  if (f.status !== "planned") return null;
  if (inCourse(f)) return { tone: "doing", label: k("filing.head.going") };
  if (pkg?.status === "built" && pkg.checked) {
    return pkg.holds.length === 0
      ? { tone: "attention", label: k("filing.ready") }
      : { tone: "attention", label: k("filing.held") };
  }
  if (pkg?.status === "failed") return { tone: "attention", label: k("filing.head.failed") };
  if (pkg?.status === "building" || pkg?.status === "built") return { tone: "doing", label: k("filing.head.building") };
  return { tone: "waiting", label: k("filing.head.waiting") };
}

function Filing({
  caseId,
  f,
  writes,
  term,
  chip = true,
}: {
  caseId: string;
  f: FilingRow;
  writes: boolean;
  /** The lawyer's filing term in force, for the way chosen here. */
  term: FilingTerm | null;
  /** Its state in a chip beside its name; off where the card's head says it, the card holding only this one. */
  chip?: boolean;
}) {
  const pkg = f.package;
  const system =
    pkg?.system && has(`filing.system.${pkg.system}`) ? k(`filing.system.${pkg.system}`) : k("filing.system.outro");
  const going = inCourse(f);
  const built = pkg?.status === "built" && pkg.checked && !going;
  const ready = built && pkg?.holds.length === 0;
  // Ready, by hand: the lawyer files on the court's screen with the package and the sheet, then keeps the receipt here.
  const byHand = writes && ready && f.status === "planned" && f.mine && receiptByHand(f);
  // Whose turn the package ready waits for: the reader's, filing by hand, or another lawyer's of the lawsuit.
  const otherLawyer = ready && f.status === "planned" && f.mine === false;
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-b py-3 first:pt-0 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary text-sm font-bold">
          {f.cnj ? `${f.court} · ${cnjOf(f.cnj)}` : t("filing.lawsuit", { court: f.court, system })}
        </span>
        {f.status === "filed" ? (
          <Chip tone="success">
            {f.receipt
              ? t("filing.receipt", { day: courtDay(f.receipt.filed_on), number: cnjOf(f.receipt.number) })
              : k("filing.filed")}
          </Chip>
        ) : built && chip ? (
          <Chip tone={ready ? "success" : "warning"}>{ready ? k("filing.ready") : k("filing.held")}</Chip>
        ) : null}
      </span>
      <Turn f={f} />
      {byHand ? <StateLine tone="attention" doing={t("filing.turn.hand", { system, court: f.court })} /> : null}
      {otherLawyer ? <StateLine tone="waiting" doing={k("filing.turn.lawyer")} /> : null}
      {f.status === "planned" && !f.confirmed ? <StateLine tone="waiting" doing={k("filing.waits_check")} /> : null}
      {f.status === "planned" && f.confirmed && !f.piece_issued && !pkg ? (
        <StateLine tone="waiting" doing={k("filing.waits_piece")} />
      ) : null}
      {pkg?.status === "building" ? <StateLine doing={k("filing.building")} /> : null}
      {pkg?.status === "built" && !pkg.checked ? <StateLine doing={k("filing.checking")} /> : null}
      {pkg?.status === "failed" ? <StateLine tone="attention" doing={k("filing.failed")} /> : null}
      {f.status === "planned" && pkg?.status === "built" && pkg.holds.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {pkg.holds.map((hold) => (
            <li key={hold} className="text-text-primary text-sm">
              {has(`filing.hold.${hold}`) ? k(`filing.hold.${hold}`) : k("filing.held")}
              {hold === "contact_missing" && pkg.contact_asked ? (
                <span className="text-text-secondary-dark"> {k("filing.contact_asked")}</span>
              ) : null}
            </li>
          ))}
          {pkg.problems.map((p) => (
            <li key={p.key + p.code} className="text-text-secondary-dark text-sm">
              {has(`filing.problem.${p.code}`)
                ? t(`filing.problem.${p.code}` as TribunaisKey, { name: p.label || k("filing.problem_file") })
                : p.code}
            </li>
          ))}
        </ul>
      ) : null}
      {f.status === "planned" && pkg?.sign_waits && pkg.sign_asked ? (
        <span className="text-text-secondary-dark text-sm">{k("filing.sign_asked")}</span>
      ) : f.status === "planned" && pkg?.sign_waits && pkg.i_sign === false ? (
        <span className="text-text-secondary-dark text-sm">{k("filing.sign_waits")}</span>
      ) : null}
      {pkg && pkg.items.length > 0 && f.status === "planned" ? (
        // The package as a thing of its own: what it is, how many files, signed or not, to download, its files in order
        // and, by hand, the sheet that walks the court's screen.
        <div className="border-grey-100 flex flex-col gap-2 rounded-lg border px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <PackageIcon size={24} aria-hidden className="text-primary shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-text-primary text-sm font-semibold">{k("filing.package")}</span>
              <span className="text-text-muted text-xs">
                {[
                  t("filing.package_files", { count: pkg.items.length }),
                  pkg.items.every((i) => i.signed) ? k("filing.signed") : null,
                  pkg.requested_alone ? k("filing.package_alone") : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {pkg.status === "built" ? (
              <a className="text-primary text-sm font-semibold" href={`/api/protocolo/pacote/${pkg.id}`} download>
                {k("filing.download")}
              </a>
            ) : null}
          </div>
          <details className="text-sm">
            <summary className="text-primary cursor-pointer font-semibold">{k("filing.files_show")}</summary>
            <ol className="text-text-secondary-dark mt-2 flex flex-col gap-1">
              {pkg.items.map((item) => (
                <li key={item.position}>{item.name}</li>
              ))}
            </ol>
          </details>
          {writes && ready && f.status === "planned" && receiptByHand(f) ? (
            <Link className="text-primary text-sm font-semibold" href={`/casos/${caseId}/ficha/${pkg.id}`}>
              {t("sheet.open")}
            </Link>
          ) : null}
        </div>
      ) : null}
      {f.receipt?.before ? <span className="text-text-muted text-xs">{k("filing.receipt_before")}</span> : null}
      {f.cnj ? <Course caseId={caseId} f={f} writes={writes} /> : null}
      <Facts caseId={caseId} facts={f.facts} writes={writes} />
      <Amount f={f} />
      <Paths caseId={caseId} f={f} writes={writes} />
      {f.cnj ? (
        <span className="flex flex-col gap-1">
          {f.history.state === "read" && f.history.read_at ? (
            <span className="text-text-secondary-dark text-xs">
              {t("history.read", { day: courtDay(f.history.read_at.slice(0, 10)), count: f.history.count ?? 0 })}
            </span>
          ) : f.history.state === "asked" ? (
            <span className="text-text-secondary-dark text-xs">{k("history.asked")}</span>
          ) : f.history.state === "failed" ? (
            <span className="text-text-secondary-dark text-xs">{k("history.failed")}</span>
          ) : null}
          {writes && (f.history.state === null || f.history.state === "failed") ? (
            <AskHistory
              caseId={caseId}
              lawsuit={f.lawsuit_id}
              again={f.history.state === "failed"}
              words={{
                ask: k("history.ask"),
                askAgain: k("history.ask_again"),
                asked: k("history.asked_said"),
                working: k("acts.working"),
                failed: k("error.failed"),
                errors: errorsOf(FACT_ERRORS),
              }}
            />
          ) : null}
        </span>
      ) : null}
      {writes && f.status === "planned" && f.mine && f.system_key ? <WayHere f={f} ready={ready} term={term} /> : null}
      {writes && f.status === "planned" ? (
        <FilingActs
          caseId={caseId}
          lawsuit={f.lawsuit_id}
          canRequest={f.confirmed && f.piece_issued && !pkg?.holds.includes("may_be_at_court")}
          rebuild={Boolean(pkg)}
          canReceipt={f.confirmed && receiptByHand(f)}
          receiptFirst={byHand}
          signPackage={pkg && pkg.sign_waits && !pkg.sign_asked && pkg.i_sign ? pkg.id : null}
          words={filingWords()}
        />
      ) : null}
    </li>
  );
}

const FACT_ERRORS = [
  "fact_not_found",
  "correct_reason",
  "case_not_reopenable",
  "history_already",
  "history_cap",
  "lawsuit_not_found",
  "path_not_found",
  "path_not_open",
];

function errorsOf(codes: string[]): Record<string, string> {
  return Object.fromEntries(codes.map((c) => [c, k(`error.${c}`)]));
}

function factWords(): FactWords {
  return {
    confirm: k("outcome.confirm"),
    confirmed: k("outcome.confirmed"),
    correct: k("outcome.correct"),
    reason: k("outcome.correct_reason"),
    corrected: k("outcome.corrected_saved"),
    back: k("acts.back"),
    working: k("acts.working"),
    failed: k("error.failed"),
    errors: errorsOf(FACT_ERRORS),
  };
}

/** What OneJur read of a lawsuit's outcome: each fact with the court's words, said as OneJur's, that it may err. */
function Facts({ caseId, facts, writes }: { caseId: string; facts: FilingRow["facts"]; writes: boolean }) {
  if (facts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-text-primary text-sm font-semibold">{k("outcome.title")}</span>
      <ul className="flex flex-col gap-2">
        {facts.map((f) => (
          <li key={f.id} className="flex flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-text-primary font-semibold">
                {[
                  k(`outcome.kind.${f.kind}`),
                  f.result && has(`outcome.result.${f.result}`) ? k(`outcome.result.${f.result}`) : null,
                  f.cents
                    ? f.per_claimant
                      ? t("outcome.value_each", { value: money(f.cents) })
                      : t("outcome.value", { value: money(f.cents) })
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {f.status === "to_confirm" ? <Chip tone="warning">{k("outcome.to_confirm")}</Chip> : null}
            </span>
            {f.claims.length > 0 ? <Claims claims={f.claims} /> : null}
            {f.words ? <span className="text-text-secondary-dark text-xs">{f.words}</span> : null}
            {f.status === "corrected" && f.corrected_reason ? (
              <span className="text-text-secondary-dark text-xs">
                {t("outcome.corrected", { reason: f.corrected_reason })}
              </span>
            ) : null}
            {writes && f.status !== "corrected" ? (
              <FactActs caseId={caseId} fact={f.id} waiting={f.status === "to_confirm"} words={factWords()} />
            ) : null}
          </li>
        ))}
      </ul>
      <span className="text-text-muted text-xs">{t("outcome.may_err")}</span>
    </div>
  );
}

/** What a judgment decided of each claim, each value with whom it goes to or who pays it (TB-065, TB-A17). */
function Claims({ claims }: { claims: FilingRow["facts"][number]["claims"] }) {
  return (
    <ul className="text-text-primary flex flex-col gap-0.5 text-sm">
      {claims.map((c) => (
        <li key={c.claim}>
          {[
            has(`outcome.claim.${c.claim}`) ? k(`outcome.claim.${c.claim}`) : c.claim,
            k(`outcome.claim_result.${c.result}`),
            c.cents && !c.shares?.length
              ? c.perClaimant
                ? t("outcome.value_each", { value: money(c.cents) })
                : money(c.cents)
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          {c.shares?.length ? (
            <span className="text-text-secondary-dark">
              {" · "}
              {c.shares
                .map((share) =>
                  [money(share.cents), share.to, share.from ? t("outcome.paid_by", { who: share.from }) : null]
                    .filter(Boolean)
                    .join(" "),
                )
                .join("; ")}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** What a final judgment is worth now and the next step against its deposit (TB-067): OneJur never moves money. */
function Amount({ f }: { f: FilingRow }) {
  const a = f.amount;
  if (!a) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-text-primary text-sm font-semibold">{k("amount.title")}</span>
      <span className="text-text-primary text-sm">
        {t("amount.total", { value: money(a.total), day: courtDay(a.until) })}
        {a.deposited > 0 ? ` · ${t("amount.deposited", { value: money(a.deposited) })}` : ""}
      </span>
      <span className="text-text-secondary-dark text-sm">
        {t(`amount.step.${a.step}` as TribunaisKey, { short: money(a.short), fine: money(a.fine) })}
      </span>
      {a.missing > 0 ? <span className="text-text-muted text-xs">{k("amount.missing")}</span> : null}
      <span className="text-text-muted text-xs">{k("amount.rule")}</span>
    </div>
  );
}

/** The ways after the latest decision, the recommended one, and the lawyer's decision (TB-068). */
function Paths({ caseId, f, writes }: { caseId: string; f: FilingRow; writes: boolean }) {
  const p = f.paths;
  if (!p) return null;
  const label = (option: string) => (has(`path.${option}`) ? k(`path.${option}`) : option);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-text-primary text-sm font-semibold">{k(`path.title.${p.stage}`)}</span>
      <ul className="flex flex-col gap-1">
        {p.options.map((o) => (
          <li key={o.option} className="text-sm">
            <span className="text-text-primary font-semibold">{label(o.option)}</span>
            {o.option === p.recommended ? (
              <span className="text-text-secondary-dark"> · {k("path.recommended")}</span>
            ) : null}
            {o.costs ? (
              <span className="text-text-secondary-dark">
                {" · "}
                {[
                  o.costs.preparo ? k("path.cost.preparo") : null,
                  o.costs.fees ? t("path.cost.fees", { min: o.costs.fees.min, max: o.costs.fees.max }) : null,
                  o.costs.suspended ? k("path.cost.suspended") : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
            {o.grounds.length > 0 ? <span className="text-text-muted text-xs"> ({o.grounds.join("; ")})</span> : null}
          </li>
        ))}
      </ul>
      {p.decided ? (
        <span className="text-text-primary text-sm">{t("path.decided", { option: label(p.decided) })}</span>
      ) : writes ? (
        <DecidePath
          caseId={caseId}
          path={p.id}
          options={p.options.map((o) => ({ option: o.option, label: label(o.option) }))}
          recommended={p.recommended}
          words={{
            decided: k("path.decided_said"),
            working: k("acts.working"),
            failed: k("error.failed"),
            errors: errorsOf(FACT_ERRORS),
          }}
        />
      ) : null}
      <span className="text-text-muted text-xs">{k("path.may_err")}</span>
    </div>
  );
}

/** What the court shows of a lawsuit (TB-061): the last reading, the latest movements, the unseen counted. */
function Course({ caseId, f, writes }: { caseId: string; f: FilingRow; writes: boolean }) {
  const c = f.course;
  return (
    <div className="flex flex-col gap-2">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary text-sm font-semibold">{k("course.title")}</span>
        {c && c.unseen > 0 ? <Chip tone="info">{t("course.unseen", { count: c.unseen })}</Chip> : null}
      </span>
      <span className="text-text-secondary-dark text-xs">
        {!c
          ? k("course.waiting")
          : c.secret
            ? k("course.secret")
            : c.failure === "no_source"
              ? k("course.no_source")
              : c.failure
                ? k("course.failed")
                : c.last_ok_at
                  ? [t("course.read", { day: courtDay(c.last_ok_at.slice(0, 10)) }), c.status]
                      .filter(Boolean)
                      .join(" · ")
                  : k("course.waiting")}
      </span>
      {c && c.movements.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {c.movements.map((m) => (
            <li key={m.id} className="text-sm">
              <span className="text-text-muted text-xs">{courtDay(m.at.slice(0, 10))}</span>{" "}
              <span className={m.seen ? "text-text-secondary-dark" : "text-text-primary font-semibold"}>{m.title}</span>
              {m.detail ? <span className="text-text-secondary-dark"> · {m.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {writes ? (
        <CourseActs
          caseId={caseId}
          lawsuit={f.lawsuit_id}
          unseen={c?.unseen ?? 0}
          words={{
            now: k("course.now"),
            asked: k("course.asked"),
            seen: k("course.seen"),
            seenSaid: k("course.seen_said"),
            working: k("acts.working"),
            failed: k("error.failed"),
            errors: errorsOf(FACT_ERRORS),
          }}
        />
      ) : null}
    </div>
  );
}

function cnjOf(cnj: string): string {
  return `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;
}

/** The court's read of a case, once per request for the cards that share it. */
const readCourt = cache((claims: Claims, caseId: string) => readCaseCourt(claims, caseId).catch(() => undefined));

/** The filing of the lawsuits still to file (TB-085), in the Ação tab: the package, whose turn it is, the acts. */
export async function FilingCard({ claims, caseId }: { claims: Claims; caseId: string }) {
  // A read that failed is undefined; null is a reader who does not work the firm's publications and deadlines.
  const court = await readCourt(claims, caseId);
  if (court === undefined) return <CardFailed title={k("court.filing")} what={k("case.filing_what")} />;
  if (court === null) return null;
  const planned = court.filing.filter((f) => f.status === "planned");
  if (planned.length === 0) return null;
  // The head says where the one lawsuit stands, or the most urgent of several (each then says its own in a chip).
  const order: StateTone[] = ["attention", "failed", "waiting", "doing", "done", "info"];
  const head = planned
    .map(filingState)
    .filter((x): x is { tone: StateTone; label: string } => x !== null)
    .sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone))[0];
  return (
    <Card id="protocolo">
      <CardTitle icon={<PaperPlaneRightIcon size={22} aria-hidden />} hint={k("court.filing_hint")} state={head}>
        {k("court.filing")}
      </CardTitle>
      <ul className="flex flex-col">
        {planned.map((f) => (
          <Filing
            key={f.lawsuit_id}
            caseId={caseId}
            f={f}
            writes={court.can_triage}
            term={court.filing_terms}
            chip={planned.length > 1}
          />
        ))}
      </ul>
    </Card>
  );
}

/** What the court did and asks (the Processo tab): the lawsuits in court, the deadlines, the hearings, the publications. */
export async function CourtCard({ claims, caseId }: { claims: Claims; caseId: string }) {
  const court = await readCourt(claims, caseId);
  // One read for the four cards: when it fails, each says so under its own title, and the others of the page stay.
  if (court === undefined) {
    return (
      <>
        <CardFailed title={k("court.in_court")} what={k("case.court_what")} />
        <CardFailed title={t("court.deadlines")} what={k("case.deadlines_what")} />
        <CardFailed title={k("court.hearings")} what={k("case.hearings_what")} />
        <CardFailed title={t("court.publications")} what={k("case.publications_what")} />
      </>
    );
  }
  if (court === null) return null;
  const writes = court.can_triage;
  const nothing = court.publications.length === 0 && court.deadlines.length === 0 && court.hearings.length === 0;
  // The POP OneJur proposes on each confirmed deadline still ahead (F11, TR-034).
  const proposals = await popProposalsFor(
    claims,
    court.deadlines.filter((d) => d.status === "open").map((d) => d.id),
  );
  const lawsuitOptions = court.lawsuits.map((l) => ({ id: l.id, label: `${l.court} · ${cnjOf(l.cnj)}` }));
  const inCourt = court.filing.filter((f) => f.status !== "planned");
  const closed = court.closed_by_platform ? (
    <div id="encerramento" className="flex flex-col gap-2">
      <p className="text-text-primary m-0 text-sm">
        {t("outcome.closed", { day: courtDay(court.closed_by_platform.slice(0, 10)) })}
      </p>
      {writes ? (
        <ReopenCase
          caseId={caseId}
          words={{
            reopen: k("outcome.reopen"),
            reopened: k("outcome.reopened"),
            working: k("acts.working"),
            failed: k("error.failed"),
            errors: errorsOf(FACT_ERRORS),
          }}
        />
      ) : null}
    </div>
  ) : null;
  if (nothing && court.lawsuits.length === 0 && inCourt.length === 0 && !closed) {
    return (
      <Card id="prazos">
        <CardTitle icon={<ClockIcon size={22} aria-hidden />} hint={t("court.hint")}>
          {t("court.title")}
        </CardTitle>
        <EmptyState illustration="tribunal" layout="row" title={k("case.court_empty")} line={t("court.none")} />
      </Card>
    );
  }
  const openDeadlines = court.deadlines.filter((d) => d.status === "open").length;
  const acksOwed = court.publications.filter((p) => p.ack_owed).length;
  // One card per part (TB-085): each opens when something of it asks the firm or shows what the court did.
  return (
    <>
      {inCourt.length > 0 || closed ? (
        <Card id="no-tribunal">
          <CardTitle icon={<GavelIcon size={22} aria-hidden />} hint={k("court.in_court_hint")}>
            {k("court.in_court")}
          </CardTitle>
          {closed}
          <ul className="flex flex-col">
            {inCourt.map((f) => (
              <Filing key={f.lawsuit_id} caseId={caseId} f={f} writes={writes} term={court.filing_terms} />
            ))}
          </ul>
        </Card>
      ) : null}
      {court.lawsuits.length > 0 || court.deadlines.length > 0 ? (
        <Card id="prazos">
          <CardTitle
            icon={<ClockIcon size={22} aria-hidden />}
            hint={t("court.hint")}
            state={
              openDeadlines > 0
                ? {
                    tone: "waiting",
                    label:
                      openDeadlines === 1
                        ? k("case.deadlines_open_one")
                        : t("case.deadlines_open", { count: openDeadlines }),
                  }
                : undefined
            }
          >
            {t("court.deadlines")}
          </CardTitle>
          {court.deadlines.length > 0 ? (
            <ul className="flex flex-col">
              {court.deadlines.map((d) => (
                <DeadlineItem
                  key={d.id}
                  d={d}
                  today={court.today}
                  canConfirm={court.can_confirm}
                  canWrite={writes}
                  showCase={false}
                  words={deadlineActsWords()}
                  proposal={proposals[d.id]}
                />
              ))}
            </ul>
          ) : null}
          {writes && court.lawsuits.length > 0 ? (
            <DeadlineForm caseId={caseId} lawsuits={lawsuitOptions} acts={court.acts} words={formWords()} />
          ) : null}
        </Card>
      ) : null}
      {court.hearings.length > 0 || court.sessions.length > 0 || (writes && court.lawsuits.length > 0) ? (
        <Card id="audiencias">
          <CardTitle icon={<GavelIcon size={22} aria-hidden />}>{k("court.hearings")}</CardTitle>
          {court.hearings.length > 0 ? (
            <ul className="flex flex-col">
              {court.hearings.map((h) => (
                <Hearing
                  key={h.id}
                  caseId={caseId}
                  h={h}
                  writes={writes}
                  team={court.team}
                  contacts={court.contacts}
                  lawsuits={lawsuitOptions}
                />
              ))}
            </ul>
          ) : null}
          {writes && court.lawsuits.length > 0 ? (
            <HearingForm caseId={caseId} lawsuits={lawsuitOptions} hearing={null} words={hearingWords()} />
          ) : null}
          {court.sessions.length > 0 || (writes && court.lawsuits.length > 0) ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-text-primary m-0 text-base font-bold">{k("court.sessions")}</h3>
              {court.sessions.length > 0 ? (
                <ul className="flex flex-col">
                  {court.sessions.map((s) => (
                    <Session key={s.id} caseId={caseId} s={s} writes={writes} />
                  ))}
                </ul>
              ) : null}
              {writes && court.lawsuits[0] ? (
                <SessionForm caseId={caseId} lawsuit={court.lawsuits[0].id} words={sessionWords()} />
              ) : null}
            </section>
          ) : null}
        </Card>
      ) : null}
      {court.publications.length > 0 ? (
        <Card id="publicacoes">
          <CardTitle
            icon={<NewspaperIcon size={22} aria-hidden />}
            state={
              acksOwed > 0
                ? {
                    tone: "attention",
                    label:
                      acksOwed === 1 ? k("case.publications_ack_one") : t("case.publications_ack", { count: acksOwed }),
                  }
                : undefined
            }
          >
            {t("court.publications")}
          </CardTitle>
          <ul className="flex flex-col">
            {court.publications.map((p) => (
              <li key={p.id} className="border-grey-100 border-b last:border-b-0">
                {/* A closed row with its state; the court's words and OneJur's reading open on a click. */}
                <details open={p.urgent && p.ack_owed}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 py-3 text-sm">
                    <span className="text-text-primary font-semibold">{p.kind}</span>
                    <span className="text-text-muted">{courtDay(p.available_on)}</span>
                    {p.ack_owed ? <Chip tone="attention">{k("case.publication_ack_owed")}</Chip> : null}
                    {p.urgent ? <Chip tone="error">{k("case.publication_urgent")}</Chip> : null}
                  </summary>
                  <ul className="flex flex-col pb-3">
                    <PublicationItem p={p} canTriage={writes} showCase={false} words={publicationActsWords()} />
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
