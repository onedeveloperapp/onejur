// The limits of the Time and the payroll said once (parity TR-A08): the numbers the forms and the commands take are the
// ones the columns of migration 0132 check, so nothing a form lets through is refused by the database in silence.
import fs from "node:fs";
import path from "node:path";
import { PAYROLL_CENTS_MOST } from "@onejur/rules/folha";
import { describe, expect, it } from "vitest";
import { TEAM_LIMITS } from "./pessoas-limites.ts";

const migration = fs.readFileSync(
  path.resolve(
    __dirname,
    "..",
    "..",
    "..",
    "..",
    "..",
    "..",
    "packages",
    "db",
    "migrations",
    "0132_o_time_e_a_folha.sql",
  ),
  "utf8",
);

describe("the limits of the Time and the payroll", () => {
  it("are the columns' own", () => {
    expect(migration).toContain(`char_length(name) between 2 and ${TEAM_LIMITS.name}`);
    expect(migration).toContain(`char_length(job_title) between 2 and ${TEAM_LIMITS.jobTitle}`);
    expect(migration).toContain(`char_length(left_reason) between 3 and ${TEAM_LIMITS.reason}`);
    expect(migration).toContain(`char_length(email) <= ${TEAM_LIMITS.email}`);
    expect(migration).toContain(`coalesce(gross_cents, 0) between 0 and ${TEAM_LIMITS.cents}`);
  });

  it("and the rule's", () => {
    expect(TEAM_LIMITS.cents).toBe(PAYROLL_CENTS_MOST);
  });
});
