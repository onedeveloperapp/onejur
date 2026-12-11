// What the page of "O que o OneJur decide" and its side panel share (parity IA-018, IA-019, IA-023): the words of a
// decision and of the form, and the body of the panel, read when it opens: the decision's name, what OneJur does in
// it, and the choice, for a partner or who manages the firm account; anyone else reads how it is taken now.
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
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import { shownDay } from "../../../../../ui/time.ts";
import { ChoiceForm, type ChoiceWords } from "./choice-form.tsx";

/** A decision's name and what OneJur does in it; a decision the catalog has no words for is named by its key. */
export function decisionWords(key: string): { title: string; body: string | null } {
  const title = `decision.${key}.title`;
  const body = `decision.${key}.body`;
  return { title: iaHas(title) ? t(title) : key, body: iaHas(body) ? t(body) : null };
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
