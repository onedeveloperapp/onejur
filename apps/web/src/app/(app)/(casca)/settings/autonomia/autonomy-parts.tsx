// What the page of "O que o OneJur decide" and its side panel share (parity IA-018, IA-019, IA-023): the words of a
// decision and of the form, and the body of the panel, read when it opens: the decision's name, what OneJur does in
// it, and the choice, for a partner or who manages the firm account; anyone else reads how it is taken now. On the
// page, what each decision does stays in sight under its name (what the person releases when they choose), and how
// OneJur does it, the rule and its cases, sits behind "Como o OneJur faz".
import {
  iaHas,
  iaRefusal,
  iaRefusals,
  iaWords as t,
  readFirmAutonomy,
  type AutonomyMode,
  type AutonomyRow,
} from "../../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { InfoHint } from "../../../../../ui/info-hint.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import { shownDay } from "../../../../../ui/time.ts";
import type { Tone } from "../../../../../ui/tone.ts";
import { SAVED } from "../saved-ids.ts";
import { SavedNote } from "../saved-note.tsx";
import { ChoiceForm, type ChoiceWords } from "./choice-form.tsx";

/**
 * A decision's name, what OneJur does in it in one line, and how it does it; a decision the catalog has no words for
 * is named by its key.
 */
export function decisionWords(key: string): { title: string; what: string | null; body: string | null } {
  const title = `decision.${key}.title`;
  const what = `decision.${key}.what`;
  const body = `decision.${key}.body`;
  return {
    title: iaHas(title) ? t(title) : key,
    what: iaHas(what) ? t(what) : null,
    body: iaHas(body) ? t(body) : null,
  };
}

/** How a decision is taken now, in the screen's words. */
export function nowLine(decision: Pick<AutonomyRow, "mode" | "sample_percent">): string {
  if (decision.mode === "sampled") return t("autonomy.now_sampled", { percent: decision.sample_percent });
  return decision.mode === "approval" ? t("autonomy.now_approval") : t("autonomy.now_auto");
}

/** Who chose and when, or that it is the platform's default. */
export function chosenLine(decision: Pick<AutonomyRow, "chosen" | "changed_by_name" | "changed_at">): string {
  if (!decision.chosen || !decision.changed_at) return t("autonomy.default");
  const day = shownDay(decision.changed_at);
  return decision.changed_by_name
    ? t("autonomy.changed", { name: decision.changed_by_name, day })
    : t("autonomy.changed_unnamed", { day });
}

const REFUSALS = ["mode_invalid", "sample_invalid", "decision_unknown", "not_allowed"] as const;

function choiceWords(): ChoiceWords {
  const mode = (m: AutonomyMode) =>
    m === "auto"
      ? { title: t("autonomy.choice_auto"), line: t("autonomy.choice_auto_line") }
      : m === "sampled"
        ? { title: t("autonomy.choice_sampled"), line: t("autonomy.choice_sampled_line") }
        : { title: t("autonomy.choice_approval"), line: t("autonomy.choice_approval_line") };
  return {
    legend: t("autonomy.choice_legend"),
    modes: { auto: mode("auto"), sampled: mode("sampled"), approval: mode("approval") },
    sampleLabel: t("autonomy.sample_label"),
    sampleHint: t("autonomy.sample_hint"),
    save: t("autonomy.save"),
    saving: t("autonomy.saving"),
    unchanged: t("autonomy.unchanged"),
    failed: iaRefusal("failed"),
    errors: iaRefusals(REFUSALS),
  };
}

export async function ChoiceBody({ decision: key, inPanel }: { decision: string; inPanel: boolean }) {
  const claims = await currentClaims();
  const read = claims ? await readFirmAutonomy(claims).catch(() => null) : null;
  if (!read?.viewer.ok) return <CardFailed what={t("autonomy.what")} className="border-0 p-0" />;
  const decision = read.decisions.find((d) => d.key === key);
  if (!decision) return <Notice tone="info">{t("autonomy.not_found")}</Notice>;
  const words = decisionWords(decision.key);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-text-primary text-lg font-bold">{words.title}</h2>
        {words.body ? <p className="text-text-secondary-dark text-sm">{words.body}</p> : null}
        <p className="text-text-muted text-sm">
          {nowLine(decision)} · {chosenLine(decision)}
        </p>
      </div>
      {decision.held ? <Notice tone="warning">{t("autonomy.held")}</Notice> : null}
      {decision.can_change ? (
        <ChoiceForm
          decision={decision.key}
          modes={decision.modes}
          mode={decision.chosen ?? decision.default_mode}
          samplePercent={decision.sample_percent}
          inPanel={inPanel}
          words={choiceWords()}
        />
      ) : (
        <Notice tone="info">{t("autonomy.only_deciders")}</Notice>
      )}
    </div>
  );
}

export function ChoiceSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-6 w-2/3 rounded-md" />
      <Skeleton className="h-16 rounded-md" />
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="h-16 rounded-md" />
      ))}
      <Skeleton className="h-11 w-32 rounded-md" />
    </div>
  );
}

const TONE: Record<AutonomyMode, Tone> = { auto: "success", sampled: "info", approval: "primary" };

/** A decision as the page lists it (and the Atendente page's tab, AT-057): how it is taken now, who chose, the way to change it. */
export function Decision({ decision }: { decision: AutonomyRow }) {
  const words = decisionWords(decision.key);
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h3 className="text-text-primary text-base font-bold">{words.title}</h3>
          {words.what ? <p className="text-text-secondary-dark text-sm">{words.what}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={TONE[decision.mode]}>{nowLine(decision)}</Chip>
            {decision.lawyer_act ? (
              <span className="inline-flex items-center gap-1">
                <Chip>{t("autonomy.lawyer_act")}</Chip>
                <InfoHint
                  text={t("autonomy.lawyer_act_hint")}
                  openLabel={t("autonomy.info_open")}
                  closeLabel={t("autonomy.info_close")}
                />
              </span>
            ) : null}
          </div>
          <p className="text-text-muted text-sm">{chosenLine(decision)}</p>
        </div>
        {decision.can_change ? (
          <ButtonLink href={`/settings/autonomia/${decision.key}`} variant="outline" size="sm" className="shrink-0">
            {t("autonomy.change")}
          </ButtonLink>
        ) : null}
      </div>
      <SavedNote id={SAVED.decision(decision.key)} text={t("autonomy.saved")} />
      {decision.held ? <Notice tone="warning">{t("autonomy.held")}</Notice> : null}
      {/* With no line of what it does, the whole of it stays in sight: it is what the person releases. */}
      {words.body && words.what ? (
        <details className="group text-sm">
          <summary className="text-primary-strong w-fit cursor-pointer font-semibold">{t("autonomy.how")}</summary>
          <p className="text-text-secondary-dark mt-1.5">{words.body}</p>
        </details>
      ) : words.body ? (
        <p className="text-text-secondary-dark text-sm">{words.body}</p>
      ) : null}
    </li>
  );
}
