// The closing goals, the pure half (parity TR-056; TR-A08: a limit is declared once): the answer read, where each goal
// stands, the views, the periods the panel offers, the progress, the schema the command takes, and the limits the form,
// the command and the column share.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  archiveSchema,
  closingGoalsOf,
  firstView,
  GOAL_LIMITS,
  goalCounts,
  goalPhase,
  goalProgress,
  goalSchema,
  goalsOfView,
  periodPresets,
  viewOfPeriod,
  wholeMonth,
  type ClosingGoal,
} from "./metas.ts";

const TODAY = "2026-12-15";
const goal = (id: string, startsOn: string, endsOn: string, fields: Partial<ClosingGoal> = {}): ClosingGoal => ({
  id,
  startsOn,
  endsOn,
  area: null,
  areaName: null,
  caseType: null,
  caseTypeName: null,
  target: 10,
  closings: 4,
  archivedAt: null,
  archiveReason: null,
  ...fields,
});

describe("the closing goals", () => {
  it("reads the database's answer, and never a failed read as an empty list", () => {
    expect(closingGoalsOf(null)).toBeNull();
    expect(closingGoalsOf({ today: TODAY })).toBeNull();
    const read = closingGoalsOf({
      today: TODAY,
      tests_counted: true,
      may_manage: true,
      goals: [
        {
          id: "g1",
          starts_on: "2026-12-01",
          ends_on: "2026-12-31",
          target: 5,
          closings: 2,
          area: "Consumidor",
          area_id: "a1",
          case_type: "consumo",
          case_type_name: "Consumo",
        },
        { id: "g2", starts_on: "x", ends_on: "2026-12-31" },
      ],
      areas: [{ id: "a1", name: "Consumidor", types: [{ key: "consumo", name: "Consumo" }, { key: "" }] }],
    });
    expect(read?.goals.map((item) => [item.id, item.areaName, item.caseTypeName, item.closings])).toEqual([
      ["g1", "Consumidor", "Consumo", 2],
    ]);
    expect(read?.areas).toEqual([{ id: "a1", name: "Consumidor", types: [{ key: "consumo", name: "Consumo" }] }]);
    expect([read?.testsCounted, read?.mayManage]).toEqual([true, true]);
  });

  it("places each goal in force, to come, ended or archived, and opens on the goals in force", () => {
    const goals = [
      goal("now", "2026-12-01", "2026-12-31"),
      goal("next", "2027-01-01", "2027-01-31"),
      goal("past", "2026-11-01", "2026-11-30"),
      goal("old", "2026-10-01", "2026-10-31"),
      goal("gone", "2026-12-01", "2026-12-31", { archivedAt: "2026-12-10T10:00:00Z", archiveReason: "Trocada" }),
    ];
    expect(goals.map((item) => goalPhase(item, TODAY))).toEqual(["now", "next", "past", "past", "archived"]);
    const counts = goalCounts(goals, TODAY);
    expect(counts).toEqual({ "em-vigor": 1, proximas: 1, encerradas: 2, arquivadas: 1 });
    expect(goalsOfView(goals, "encerradas", TODAY).map((item) => item.id)).toEqual(["past", "old"]);
    expect(firstView(counts)).toBe("em-vigor");
    expect(firstView({ "em-vigor": 0, proximas: 0, encerradas: 3, arquivadas: 0 })).toBe("encerradas");
    expect(viewOfPeriod("2027-01-01", "2027-01-31", TODAY)).toBe("proximas");
  });

  it("says how far a goal went, never past its target", () => {
    expect(goalProgress({ closings: 4, target: 10 })).toEqual({ done: 4, target: 10, percent: 40 });
    expect(goalProgress({ closings: 14, target: 10 }).percent).toBe(100);
  });

  it("offers this month, the next one and this quarter", () => {
    expect(periodPresets(TODAY)).toEqual({
      month: { startsOn: "2026-12-01", endsOn: "2026-12-31" },
      next: { startsOn: "2027-01-01", endsOn: "2027-01-31" },
      quarter: { startsOn: "2026-10-01", endsOn: "2026-12-31" },
    });
    expect(wholeMonth("2026-02-01", "2026-02-28")).toBe(true);
    expect(wholeMonth("2026-12-01", "2026-12-30")).toBe(false);
  });
});

describe("what a save sends", () => {
  const base = { id: null, startsOn: "2026-12-01", endsOn: "2026-12-31", area: null, caseType: null, target: 5 };

  it("takes a goal within the limits and refuses one past them, never cutting what was typed", () => {
    expect(goalSchema.safeParse(base).success).toBe(true);
    expect(goalSchema.safeParse({ ...base, target: 0 }).success).toBe(false);
    expect(goalSchema.safeParse({ ...base, target: GOAL_LIMITS.targetMax + 1 }).success).toBe(false);
    expect(goalSchema.safeParse({ ...base, endsOn: "2026-11-30" }).success).toBe(false);
    expect(goalSchema.safeParse({ ...base, endsOn: "2028-01-01" }).success).toBe(false);
    expect(goalSchema.safeParse({ ...base, caseType: "consumo" }).success).toBe(false);
    const typed = "x".repeat(GOAL_LIMITS.caseTypeMax + 1);
    expect(
      goalSchema.safeParse({ ...base, area: "8a3e1c1e-4c0b-4f7e-9c5d-2b1a0f9e8d7c", caseType: typed }).success,
    ).toBe(false);
    expect(
      archiveSchema.safeParse({ id: "8a3e1c1e-4c0b-4f7e-9c5d-2b1a0f9e8d7c", archive: true, reason: "x".repeat(301) })
        .success,
    ).toBe(false);
  });

  it("says the same limits as the column's checks and the command", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../..");
    const migration = readFileSync(
      path.join(root, "packages/db/migrations/0131_os_numeros_a_controladoria_e_as_metas.sql"),
      "utf8",
    );
    const command = readFileSync(path.join(root, "packages/db/functions/api/gestao_goal_save.sql"), "utf8");
    const archive = readFileSync(path.join(root, "packages/db/functions/api/gestao_goal_archive.sql"), "utf8");
    expect(migration).toContain(`ends_on - starts_on <= ${GOAL_LIMITS.periodDays}`);
    expect(migration).toContain(`target between 1 and ${GOAL_LIMITS.targetMax}`);
    expect(migration).toContain(`between 1 and ${GOAL_LIMITS.caseTypeMax}`);
    expect(migration).toContain(`between ${GOAL_LIMITS.reasonMin} and ${GOAL_LIMITS.reasonMax}`);
    expect(command).toContain(`p_ends_on - p_starts_on > ${GOAL_LIMITS.periodDays}`);
    expect(command).toContain(`not between 1 and ${GOAL_LIMITS.targetMax}`);
    expect(command).toContain(`char_length(v_type) > ${GOAL_LIMITS.caseTypeMax}`);
    expect(archive).toContain(`not between ${GOAL_LIMITS.reasonMin} and ${GOAL_LIMITS.reasonMax}`);
  });
});
