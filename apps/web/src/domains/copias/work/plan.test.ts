// What the nightly dump carries (docs/PLANO.md 4.8; D46): the arguments pg_dump gets, the place of each kind of table,
// and the list of OneJur's schemas held equal to the migrator's.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AUTH_NEVER, copiedTables, dumpArguments, placementOf, SCHEMAS_LEFT_OUT, TABLE_SCHEMAS } from "./plan.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("the nightly dump's plan", () => {
  it("never carries a second factor's seed, a session or a refresh token, even of a table the project has not yet", () => {
    const args = dumpArguments(["users", "identities", "sessions", "audit_log_entries"]);
    for (const table of [
      "mfa_factors",
      "mfa_challenges",
      "mfa_amr_claims",
      "sessions",
      "refresh_tokens",
      "one_time_tokens",
      "flow_state",
    ]) {
      expect(args).toContain(`--exclude-table-data=auth.${table}`);
      expect(AUTH_NEVER[table]).toBeTruthy();
    }
    expect(args).toContain("--exclude-table-data=auth.audit_log_entries");
    expect(args).not.toContain("--exclude-table-data=auth.users");
    expect(args).not.toContain("--exclude-table-data=auth.identities");
  });

  it("leaves out the vault's rows and the cache's, keeps their structure, and leaves Supabase's schemas out whole", () => {
    const args = dumpArguments([]);
    expect(args).toContain("--exclude-table-data=custody.*");
    expect(args).toContain("--exclude-table-data=ops.read_cache");
    expect(args).not.toContain("--exclude-schema=custody");
    for (const schema of ["storage", "realtime", "vault", "extensions", "graphql"])
      expect(args).toContain(`--exclude-schema=${schema}`);
    expect(args.slice(0, 2)).toEqual(["--format=custom", "--no-password"]);
    // The connection goes by the environment: no address, no login, no password in the arguments.
    expect(args.some((a) => /postgres(ql)?:\/\/|password=|--dbname|--host/u.test(a))).toBe(false);
  });

  it("names only plain tables to pg_dump, never a pattern a catalog name could turn into another", () => {
    const args = dumpArguments(["users", "evil;drop", 'x"y', "Sessions"]);
    expect(args.some((a) => /evil|x"y|Sessions/u.test(a))).toBe(false);
  });

  it("places every kind of table, with a reason for what it leaves out", () => {
    expect(placementOf("cases", "cases")).toEqual({ copied: true });
    expect(placementOf("auth", "users")).toEqual({ copied: true });
    expect(placementOf("auth", "mfa_factors")).toMatchObject({ copied: false, whole: false });
    expect(placementOf("auth", "algo_novo_do_supabase")).toMatchObject({ copied: false, whole: false });
    expect(placementOf("custody", "secrets")).toMatchObject({ copied: false, whole: false });
    expect(placementOf("storage", "objects")).toMatchObject({ copied: false, whole: true });
    expect(placementOf("esquema_novo", "tabela")).toBeNull();
    expect(placementOf("public", "tabela_solta")).toBeNull();
    for (const [schema, reason] of Object.entries(SCHEMAS_LEFT_OUT)) {
      expect(reason.length, schema).toBeGreaterThan(10);
      expect(reason, schema).not.toMatch(/[—–!]/u);
    }
  });

  it("checks in the drill only OneJur's tables whose rows it carries", () => {
    expect(
      copiedTables([
        { schema: "cases", table: "cases" },
        { schema: "custody", table: "secrets" },
        { schema: "auth", table: "users" },
        { schema: "ops", table: "read_cache" },
      ]),
    ).toEqual(["cases.cases"]);
  });

  it("knows the same schemas of tables as the migrator", () => {
    const lib = readFileSync(path.join(here, "..", "..", "..", "..", "..", "..", "scripts", "db", "lib.mjs"), "utf8");
    const listed = /export const TABLE_SCHEMAS = \[([\s\S]*?)\];/u.exec(lib)?.[1] ?? "";
    const names = [...listed.matchAll(/"([a-z_]+)"/gu)].map((m) => m[1]);
    expect(names).toEqual([...TABLE_SCHEMAS]);
  });
});
