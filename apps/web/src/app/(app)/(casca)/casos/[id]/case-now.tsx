// The top of a case (caso-v2; the review of 2026-12-17, caso-3, caso-5, caso-10): with whom the case is and since
// when, then each line that waits someone, a link to the card where it is solved (the tabs open its tab and bring the
// card into view); what OneJur does next said apart, never as whose turn it is; the path of the case under it. While
// the worker computes the state again the top says so, and since when once that takes longer than it should.
import { CompassIcon, HourglassIcon } from "@phosphor-icons/react/ssr";
import type { CaseLine, CaseStep } from "@onejur/rules/caso";
import { CASE_STEPS } from "@onejur/rules/caso";
import { casesDay as day, casesHas, casesWords as t, type CaseTop } from "../../../../../domains/casos/index.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { StateLine } from "../../../../../ui/state-line.tsx";
import type { Tone } from "../../../../../ui/tone.ts";

const OWNER_TONE: Record<string, Tone> = {
  client: "info",
  firm: "warning",
  platform: "primary",
  court: "neutral",
  closed: "neutral",
};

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

function Path({ step }: { step: CaseStep | null }) {
  const at = step ? CASE_STEPS.indexOf(step) : -1;
  return (
    <div className="border-grey-100 flex flex-col gap-2 border-t pt-3">
      <p className="text-text-muted flex items-center gap-1.5 text-xs font-semibold">
        <CompassIcon size={16} aria-hidden />
        {t("case.path")}
      </p>
      <ol className="flex flex-wrap gap-2">
        {CASE_STEPS.map((s: CaseStep, i) => {
          const done = at >= 0 && i < at;
          const current = i === at;
          return (
            <li
              key={s}
              aria-current={current ? "step" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold",
                current ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100",
                done ? "text-text-secondary-dark" : current ? "" : "text-text-muted",
              )}
            >
              {t(`step.${s}`)}
              {done ? <span className="font-normal">· {t("case.step_done")}</span> : null}
              {current ? <span className="font-normal">· {t("case.step_now")}</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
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
      {top.updating ? <Updating top={top} now={now} /> : null}
      {state ? (
        <>
          <p className="flex flex-wrap items-center gap-2">
            <Chip tone={OWNER_TONE[state.holder] ?? "neutral"}>
              {closed ? t(`stage.${top.stage}`) : t(`holder.${state.holder}`)}
            </Chip>
            <span className="text-text-secondary-dark text-sm">{t("case.since", { day: day(state.step_since) })}</span>
            {state.flags.includes("stagnant") ? <Chip tone="warning">{t("cases.stagnant")}</Chip> : null}
          </p>
          {waiting.length === 0 ? (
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
      {closed ? null : <Path step={state?.step ?? null} />}
    </Card>
  );
}
