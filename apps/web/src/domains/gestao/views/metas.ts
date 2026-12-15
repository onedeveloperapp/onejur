/**
 * The closing goals of the controladoria (parity TR-056; ONE's `lib/controladoria/goals.ts`, carried for what stays
 * general): a goal of closings for a period, for every case of the firm or a part of them (an area of the firm and a
 * kind of its cases). A closing is the rule fechamento-v1's (a case closes once, on the day the later of the signed
 * paper and the essential documents accepted came), counted by the database from what the worker stored. Pure: the
 * answer read, where each goal stands against today, the views of the list, the periods the panel offers, the
 * progress, and the limits the form, the command and the column share (TR-A08: declared once).
 */
import { z } from "zod";

/** The limits of a goal, the same as the column's checks (migration 0131) and the panel's fields. */
export const GOAL_LIMITS = {
  /** The longest period, in days between its first and its last day. */
  periodDays: 366,
  /** The most closings a goal asks. */
  targetMax: 1_000_000,
  caseTypeMax: 80,
  reasonMin: 3,
  reasonMax: 300,
} as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);

/** What a save sends, checked again by the command: a server action is a public endpoint. */
export const goalSchema = z
  .object({
    id: z.uuid().nullable(),
    startsOn: day,
    endsOn: day,
    area: z.uuid().nullable(),
    caseType: z.string().trim().min(1).max(GOAL_LIMITS.caseTypeMax).nullable(),
    target: z.number().int().min(1).max(GOAL_LIMITS.targetMax),
  })
  .refine((goal) => goal.caseType === null || goal.area !== null, { path: ["caseType"] })
  .refine(
    (goal) => {
      const span = (Date.parse(goal.endsOn) - Date.parse(goal.startsOn)) / 86_400_000;
      return Number.isFinite(span) && span >= 0 && span <= GOAL_LIMITS.periodDays;
    },
    { path: ["endsOn"] },
  );
export type GoalInput = z.infer<typeof goalSchema>;

export const archiveSchema = z.object({
  id: z.uuid(),
  archive: z.boolean(),
  reason: z.string().trim().max(GOAL_LIMITS.reasonMax).nullable(),
});

export interface ClosingGoal {
  id: string;
  /** The period, days of Brasília (`YYYY-MM-DD`), both included. */
  startsOn: string;
  endsOn: string;
  /** The area of the firm, by its id and its name, and a kind of its cases by its key and its name. */
  area: string | null;
  areaName: string | null;
  caseType: string | null;
  caseTypeName: string | null;
  target: number;
  closings: number;
  archivedAt: string | null;
  archiveReason: string | null;
}

export interface GoalArea {
  id: string;
  name: string;
  types: { key: string; name: string }[];
}

export interface ClosingGoals {
  /** Today in Brasília, as the database says it. */
  today: string;
  /** The closings are of the firm's test cases, while it has no real case (TR-055). */
  testsCounted: boolean;
  mayManage: boolean;
  goals: ClosingGoal[];
  areas: GoalArea[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/** The answer of api.gestao_goals, read; null when it is not one (a read that failed is never an empty list). */
export function closingGoalsOf(raw: unknown): ClosingGoals | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (!Array.isArray(value.goals) || typeof value.today !== "string" || !DAY.test(value.today)) return null;
  return {
    today: value.today,
    testsCounted: value.tests_counted === true,
    mayManage: value.may_manage === true,
    goals: value.goals.flatMap((entry): ClosingGoal[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const goal = entry as Record<string, unknown>;
      const startsOn = text(goal.starts_on);
      const endsOn = text(goal.ends_on);
      if (typeof goal.id !== "string" || !startsOn || !endsOn || !DAY.test(startsOn) || !DAY.test(endsOn)) return [];
      return [
        {
          id: goal.id,
          startsOn,
          endsOn,
          area: text(goal.area_id),
          areaName: text(goal.area),
          caseType: text(goal.case_type),
          caseTypeName: text(goal.case_type_name),
          target: typeof goal.target === "number" && goal.target > 0 ? Math.floor(goal.target) : 1,
          closings:
            typeof goal.closings === "number" && Number.isFinite(goal.closings) && goal.closings >= 0
              ? Math.floor(goal.closings)
              : 0,
          archivedAt: text(goal.archived_at),
          archiveReason: text(goal.archive_reason),
        },
      ];
    }),
    areas: Array.isArray(value.areas)
      ? value.areas.flatMap((entry): GoalArea[] => {
          if (typeof entry !== "object" || entry === null) return [];
          const area = entry as Record<string, unknown>;
          const id = text(area.id);
          const name = text(area.name);
          if (!id || !name) return [];
          const types = Array.isArray(area.types)
            ? area.types.flatMap((item): { key: string; name: string }[] => {
                if (typeof item !== "object" || item === null) return [];
                const type = item as Record<string, unknown>;
                const key = text(type.key);
                return key ? [{ key, name: text(type.name) ?? key }] : [];
              })
            : [];
          return [{ id, name, types }];
        })
      : [],
  };
}

/** Where a goal stands against today: in force, still to come, ended, or archived. */
export type GoalPhase = "now" | "next" | "past" | "archived";

export function goalPhase(goal: Pick<ClosingGoal, "archivedAt" | "startsOn" | "endsOn">, today: string): GoalPhase {
  if (goal.archivedAt) return "archived";
  if (goal.startsOn > today) return "next";
  if (goal.endsOn < today) return "past";
  return "now";
}

/** The views of the list, in the order they are offered, each by the phase it holds. */
export const GOAL_VIEWS = ["em-vigor", "proximas", "encerradas", "arquivadas"] as const;
export type GoalView = (typeof GOAL_VIEWS)[number];
export const isGoalView = (value: unknown): value is GoalView => (GOAL_VIEWS as readonly unknown[]).includes(value);
export const VIEW_PHASE: Record<GoalView, GoalPhase> = {
  "em-vigor": "now",
  proximas: "next",
  encerradas: "past",
  arquivadas: "archived",
};

/** How many goals each view holds. */
export function goalCounts(goals: readonly ClosingGoal[], today: string): Record<GoalView, number> {
  const counts: Record<GoalView, number> = { "em-vigor": 0, proximas: 0, encerradas: 0, arquivadas: 0 };
  for (const goal of goals) {
    const phase = goalPhase(goal, today);
    const view = GOAL_VIEWS.find((key) => VIEW_PHASE[key] === phase);
    if (view) counts[view] += 1;
  }
  return counts;
}

/** The goals of a view: in force and to come the soonest to end first, the ended and archived the latest first. */
export function goalsOfView(goals: readonly ClosingGoal[], view: GoalView, today: string): ClosingGoal[] {
  const phase = VIEW_PHASE[view];
  const chosen = goals.filter((goal) => goalPhase(goal, today) === phase);
  const soonest = phase === "now" || phase === "next";
  return [...chosen].sort((a, b) =>
    soonest
      ? a.endsOn.localeCompare(b.endsOn) || a.startsOn.localeCompare(b.startsOn)
      : b.endsOn.localeCompare(a.endsOn) || b.startsOn.localeCompare(a.startsOn),
  );
}

/** The view a list opens on: the goals in force when there are any, else the next ones, else the ended ones. */
export function firstView(counts: Record<GoalView, number>): GoalView {
  if (counts["em-vigor"] > 0) return "em-vigor";
  if (counts.proximas > 0) return "proximas";
  if (counts.encerradas > 0) return "encerradas";
  return "em-vigor";
}

/** How far a goal went. */
export function goalProgress(goal: Pick<ClosingGoal, "closings" | "target">): {
  done: number;
  target: number;
  percent: number;
} {
  return {
    done: goal.closings,
    target: goal.target,
    percent: Math.min(100, Math.round((goal.closings / Math.max(1, goal.target)) * 100)),
  };
}

const pad = (value: number) => String(value).padStart(2, "0");
const iso = (year: number, month: number, dayOf: number) => `${year}-${pad(month)}-${pad(dayOf)}`;
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export type PeriodPreset = "month" | "next" | "quarter";

/** The periods the panel offers from today: this month, the next one, this quarter. */
export function periodPresets(today: string): Record<PeriodPreset, { startsOn: string; endsOn: string }> {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
  return {
    month: { startsOn: iso(year, month, 1), endsOn: iso(year, month, lastDay(year, month)) },
    next: { startsOn: iso(nextYear, nextMonth, 1), endsOn: iso(nextYear, nextMonth, lastDay(nextYear, nextMonth)) },
    quarter: {
      startsOn: iso(year, quarterStart, 1),
      endsOn: iso(year, quarterStart + 2, lastDay(year, quarterStart + 2)),
    },
  };
}

/** Whether a period is one whole calendar month, which the screens name by its month. */
export function wholeMonth(startsOn: string, endsOn: string): boolean {
  const [year, month, dayOf] = startsOn.split("-").map(Number) as [number, number, number];
  return dayOf === 1 && endsOn === iso(year, month, lastDay(year, month));
}

/** The view a goal of this period is in (one just saved: the list goes where it landed). */
export function viewOfPeriod(startsOn: string, endsOn: string, today: string): GoalView {
  if (startsOn > today) return "proximas";
  if (endsOn < today) return "encerradas";
  return "em-vigor";
}

const BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The view a goal just saved lands in, against today in Brasília. */
export function goalViewOf(startsOn: string, endsOn: string, now: Date = new Date()): GoalView {
  return viewOfPeriod(startsOn, endsOn, BRASILIA.format(now));
}
