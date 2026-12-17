// The top of a case (caso-v2; the review of 2026-12-17, caso-3, caso-5, caso-10; parity CA-015, CA-016, CA-021): the
// path of the case drawn first, as ONE's "Andamento do caso" drew it (the user, 2026-12-17: the chips of the first cut
// did not say at a glance where the case is), each step a link to the card where it is worked on; then with whom the
// case is and what happens at its step, in a sentence, since when; then each line that waits someone, a link to the
// card where it is solved (the tabs open its tab and bring the card into view); what OneJur does next said apart,
// never as whose turn it is. While the worker computes the state again the top says so, and since when once that
// takes longer than it should.
import {
  CalendarBlankIcon,
  ChatCircleDotsIcon,
  FileTextIcon,
  FlagIcon,
  FolderIcon,
  HourglassIcon,
  MoneyIcon,
  PaperPlaneRightIcon,
  PenNibIcon,
  ScalesIcon,
} from "@phosphor-icons/react/ssr";
import type { CaseLine, CaseStep } from "@onejur/rules/caso";
import { CASE_STEPS } from "@onejur/rules/caso";
import type { ReactNode } from "react";
import {
  casesDay as day,
  casesHas,
  casesWords as t,
  type CaseTop,
  type StoredState,
} from "../../../../../domains/casos/index.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { ProgressNow, ProgressSteps, type ProgressStep } from "../../../../../ui/progress-steps.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";

const STEP_ICON: Record<CaseStep, ReactNode> = {
  intake: <ChatCircleDotsIcon size={16} />,
  documents: <FolderIcon size={16} />,
  signature: <PenNibIcon size={16} />,
  drafting: <FileTextIcon size={16} />,
  filing: <PaperPlaneRightIcon size={16} />,
  hearing: <CalendarBlankIcon size={16} />,
  judgment: <ScalesIcon size={16} />,
  payment: <MoneyIcon size={16} />,
  closed: <FlagIcon size={16} />,
};

/** The card where each step is worked on; the tabs open its tab (`CARD_TABS` of case-body). */
const STEP_CARD: Partial<Record<CaseStep, string>> = {
  intake: "link",
  documents: "documentos",
  signature: "papeis",
  drafting: "pecas",
  filing: "protocolo",
  hearing: "audiencias",
  judgment: "publicacoes",
  payment: "dinheiro",
};

/**
 * What happens at each step, in a sentence; in court, what its lawsuits wait for (caso-v3: the hearing, the judgment,
 * the payment, and closing the case once a payment was published).
 */
const STEP_NOW = {
  intake: "now.intake",
  documents: "now.documents",
  signature: "now.signature",
  drafting: "now.drafting",
  filing: "now.filing",
  hearing: "now.in_court",
  judgment: "now.judgment",
  payment: "now.payment",
  closed: "now.closing",
} as const satisfies Record<CaseStep, string>;

/** How long the worker normally takes to compute a case's state again; past it, the top says it may be late. */
const LATE_MS = 5 * 60 * 1000;

const TIME = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", timeStyle: "short" });

function lineWords(line: CaseLine): string {
  const key = `line.${line.code}`;
  return casesHas(key) ? t(key) : t("line.unknown");
}

/** Since when the worker was asked the state, as `api.case_top` gives it; null when nothing is queued. */
function updatingSince(top: CaseTop): Date | null {
  const raw = top.updating_since;
  if (!raw) return null;
  const at = new Date(raw);
  return Number.isNaN(at.getTime()) ? null : at;
}

function Updating({ top, now }: { top: CaseTop; now: number }) {
  const since = updatingSince(top);
  // No job asked (the hourly net will) or one asked long ago: the state may be late, and OneJur tries again alone.
  if (!since || now - since.getTime() > LATE_MS) {
    const from = since ?? (top.state ? new Date(top.state.computed_at) : null);
    return (
      <StateLine
        tone="waiting"
        doing={from ? t("case.updating_late", { time: TIME.format(from) }) : t("case.updating")}
      />
    );
  }
  return <StateLine doing={t("case.updating")} />;
}

function Line({ line }: { line: CaseLine }) {
  const facts = [
    t(`case.owner.${line.owner}`),
    line.since ? day(line.since) : null,
    line.due ? t("case.line_due", { day: day(line.due) }) : null,
  ].filter(Boolean);
  return (
    <li>
      <a
        href={`#${line.card}`}
        data-tab={line.tab}
        className="border-grey-100 hover:bg-grey-25 flex flex-col gap-0.5 rounded-md border px-3.5 py-3 no-underline sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      >
        <span className="text-text-primary text-sm font-semibold">{lineWords(line)}</span>
        <span className="text-text-muted shrink-0 text-xs">{facts.join(" · ")}</span>
      </a>
    </li>
  );
}

/** The path of the case: every step done up to the one it is at; a case that ended has them all done. */
function Path({ step, closed }: { step: CaseStep; closed: boolean }) {
  const at = CASE_STEPS.indexOf(step);
  const steps: ProgressStep[] = CASE_STEPS.map((s: CaseStep, i) => {
    const card = STEP_CARD[s];
    return {
      key: s,
      label: t(`step.${s}`),
      state: closed || i < at ? "done" : i === at ? "current" : "next",
      icon: STEP_ICON[s],
      href: card ? `#${card}` : null,
    };
  });
  return (
    <ProgressSteps
      steps={steps}
      words={{
        label: t("case.path"),
        states: {
          done: t("case.step_done"),
          current: t("case.step_now"),
          next: t("case.step_next"),
          stopped: t("case.step_stopped"),
        },
        compact: t("case.steps_compact", {
          position: String(at + 1),
          total: String(CASE_STEPS.length),
          step: t(`step.${step}`),
        }),
        show: t("case.steps_show"),
      }}
    />
  );
}

/** With whom the case is and what happens at its step, since when. */
function Now({ top, state }: { top: CaseTop; state: StoredState }) {
  const since = t("case.since", { day: day(state.step_since) });
  const stagnant = state.flags.includes("stagnant") ? <Chip tone="warning">{t("cases.stagnant")}</Chip> : null;
  if (top.stage === "closed" || top.stage === "refused") {
    return (
      <ProgressNow
        tone={top.stage === "closed" ? "done" : "stopped"}
        lead={`${t(`stage.${top.stage}`)}.`}
        text={t(top.stage === "closed" ? "now.closed" : "now.refused")}
        aside={since}
      />
    );
  }
  return (
    <ProgressNow
      tone={state.holder === "platform" ? "doing" : "waiting"}
      lead={`${t(`holder.${state.holder}`)}.`}
      // A state of a case in court written before caso-v3 still says the filing until the worker reads it again.
      text={t(state.holder === "court" && state.step === "filing" ? "now.in_court" : STEP_NOW[state.step])}
      aside={
        <>
          {since}
          {stagnant}
        </>
      }
    />
  );
}

export function CaseNow({ top, now }: { top: CaseTop; now: number }) {
  const state = top.state;
  const closed = top.stage === "closed" || top.stage === "refused";
  const waiting = state ? state.lines.filter((line) => line.kind !== "will") : [];
  const later = state ? state.lines.filter((line) => line.kind === "will") : [];
  return (
    <Card id="agora">
      <CardTitle icon={<HourglassIcon size={22} aria-hidden />} hint={t("case.now_hint")}>
        {t("case.now")}
      </CardTitle>
      {state && top.stage !== "refused" ? <Path step={state.step} closed={closed} /> : null}
      {top.updating ? <Updating top={top} now={now} /> : null}
      {state ? (
        <>
          <Now top={top} state={state} />
          {closed && waiting.length === 0 ? null : waiting.length === 0 ? (
            <p className="text-text-secondary-dark text-sm">{t("case.nothing_waits")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {waiting.map((line) => (
                <Line key={`${line.code}-${line.card}`} line={line} />
              ))}
            </ul>
          )}
          {later.length > 0 ? (
            <div className="flex flex-col gap-1">
              <p className="text-text-muted text-xs font-semibold">{t("case.will")}</p>
              <ul className="text-text-secondary-dark flex flex-col gap-1 text-sm">
                {later.map((line) => (
                  <li key={`${line.code}-${line.card}`}>{lineWords(line)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
