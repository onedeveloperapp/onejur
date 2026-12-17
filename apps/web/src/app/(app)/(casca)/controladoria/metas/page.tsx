// The closing goals (parity TR-056, TR-055): the bar of views (Em vigor, Próximas, Encerradas, Arquivadas, each with
// how many it holds) and "Nova meta"; each goal with its period, its part of the cases and how far it went, counted by
// the rule fechamento-v1 (a case closes once, on the day the later of the signed paper and its essential documents
// accepted came); created and changed in the side panel, starting from the area, archived with its reason and brought
// back. Who manages the goals: a sócio or the controladoria (who decides, in a firm with no sócio); the others read.
// General first: an area of the firm and its kind of case, no module's dimension.
import { TargetIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  firstGoalView,
  gestaoDay,
  gestaoSay as say,
  gestaoTemplate as template,
  gestaoWords as t,
  goalCounts,
  GOAL_VIEWS,
  goalsOfView,
  isGoalView,
  readGoals,
  wholeMonth,
  type ClosingGoal,
} from "../../../../../domains/gestao/index.ts";
import { GoalsPanel, type GoalsPanelWords } from "../../../../../domains/gestao/client.metas.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { archiveGoalAction, saveGoalAction } from "./actions.ts";

export const metadata = { title: t("goals.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const MONTH_YEAR = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

function periodOf(goal: ClosingGoal): string {
  if (wholeMonth(goal.startsOn, goal.endsOn)) {
    const month = MONTH_YEAR.format(new Date(`${goal.startsOn}T12:00:00Z`));
    return month.charAt(0).toUpperCase() + month.slice(1);
  }
  return t("goals.period", { from: gestaoDay(goal.startsOn), to: gestaoDay(goal.endsOn) });
}

function scopeOf(goal: ClosingGoal): string {
  if (!goal.areaName) return t("goals.scope_all");
  return goal.caseType ? `${goal.areaName} · ${goal.caseTypeName ?? goal.caseType}` : goal.areaName;
}

const ERRORS = [
  "not_allowed",
  "goal_not_found",
  "archived",
  "not_archived",
  "area",
  "case_type",
  "caseType",
  "period",
  "target",
  "reason",
  "in_visit",
  "invalid",
] as const;

function panelWords(): GoalsPanelWords {
  const raw = (key: string) => template(key) ?? key;
  return {
    new: t("goals.new"),
    panelNew: t("goals.panel_new"),
    panelEdit: t("goals.panel_edit"),
    close: t("goals.close"),
    area: t("goals.field_area"),
    areaAll: t("goals.scope_all"),
    caseType: t("goals.field_case_type"),
    caseTypeAll: t("goals.case_type_all"),
    period: t("goals.field_period"),
    presets: {
      month: t("goals.preset.month"),
      next: t("goals.preset.next"),
      quarter: t("goals.preset.quarter"),
      other: t("goals.preset.other"),
    },
    starts: t("goals.field_starts"),
    ends: t("goals.field_ends"),
    target: t("goals.field_target"),
    targetHint: t("goals.field_target_hint"),
    save: t("goals.save"),
    saving: t("goals.saving"),
    archive: t("goals.archive"),
    restore: t("goals.restore"),
    archiveTitle: t("goals.archive_title"),
    archiveLine: raw("goals.archive_line"),
    archiveStays: t("goals.archive_stays"),
    acts: raw("goals.acts"),
    restoreTitle: raw("goals.restore_title"),
    restoreLine: t("goals.restore_line"),
    back: t("goals.cancel"),
    reason: t("goals.reason"),
    reasonHint: t("goals.reason_hint"),
    archiving: t("goals.archiving"),
    cancel: t("goals.cancel"),
    progress: raw("goals.progress"),
    archivedReason: raw("goals.archived_reason"),
    failed: t("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, say(`error.${code}`)])),
  };
}

export default async function GoalsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const claims = await currentClaims();
  if (!claims) return null;
  const header = (
    <PageHeader title={t("goals.title")} hint={t("goals.hint")} aside={<LiveLine words={liveWords()} />} />
  );
  const read = await readGoals(claims).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("goals.what")} />
      </>
    );
  }
  if (!read.goals) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<TargetIcon size={32} />}
            title={t("ctl.not_allowed_title")}
            line={t("ctl.not_allowed_line")}
            action={
              <ButtonLink href="/casos" variant="outline" size="sm">
                {t("ctl.see_cases")}
              </ButtonLink>
            }
          />
        </Card>
      </>
    );
  }
  const { goals, today, mayManage, testsCounted, areas } = read.goals;
  const counts = goalCounts(goals, today);
  const asked = one(params.ver);
  const view = isGoalView(asked) ? asked : firstGoalView(counts);
  const shown = goalsOfView(goals, view, today).map((goal) => ({
    ...goal,
    period: periodOf(goal),
    scope: scopeOf(goal),
  }));
  return (
    <>
      {header}
      {testsCounted ? <Notice tone="info">{t("goals.tests_counted")}</Notice> : null}
      {read.viewer.visit ? <Notice tone="info">{t("goals.visit")}</Notice> : null}
      <nav aria-label={t("goals.views")} className="flex flex-wrap items-center gap-2">
        {GOAL_VIEWS.map((key) => (
          <Link
            key={key}
            href={key === "em-vigor" ? "/controladoria/metas" : `/controladoria/metas?ver=${key}`}
            aria-current={key === view ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold no-underline",
              key === view
                ? "border-primary bg-primary-tint text-text-primary"
                : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
            )}
          >
            {say(`goals.view.${key}`)}
            <span className="text-text-muted font-normal">{counts[key]}</span>
          </Link>
        ))}
        <Link href="/controladoria" className="text-primary ml-auto text-sm">
          {t("goals.back")}
        </Link>
      </nav>
      {one(params.salva) === "1" ? (
        <p role="status" className="text-text-secondary-dark text-sm">
          {t("goals.saved")}
        </p>
      ) : null}
      <GoalsPanel
        goals={shown}
        areas={areas}
        today={today}
        mayManage={mayManage && !read.viewer.visit}
        startOpen={one(params.nova) === "1"}
        empty={
          shown.length === 0
            ? {
                title: say(`goals.empty.${view}`),
                line: view === "em-vigor" ? (mayManage ? t("goals.empty_line") : t("goals.who_manages")) : null,
                offerNew: view === "em-vigor",
              }
            : null
        }
        words={panelWords()}
        save={saveGoalAction}
        archive={archiveGoalAction}
      />
      <LiveTopics topics={["metas"]} />
    </>
  );
}
