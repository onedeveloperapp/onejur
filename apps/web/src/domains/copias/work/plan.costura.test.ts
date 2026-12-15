// What the nightly dump carries, held to the catalog (docs/PLANO.md 4.8; parity PL-018, the idea of the old
// NEVER_BACKED_UP list with its test): every table of the embedded database, in every schema, is either copied or left
// out with its reason, so a schema nobody declared fails here before a night copies it, or leaves it, without anybody
// deciding. Against the embedded database (npm run test:costura).
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AUTH_KEPT, AUTH_NEVER, dumpArguments, placementOf, TABLE_SCHEMAS } from "./plan.ts";

const url = process.env.EMBEDDED_DB_URL;

describe.skipIf(!url)("the dump's plan against the catalog", () => {
  let admin: Sql;
  let tables: { schema: string; table: string }[];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    tables = await admin<{ schema: string; table: string }[]>`
      select n.nspname as schema, c.relname as table
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind in ('r', 'p') and not c.relispartition
        and n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg\\_%'
      order by 1, 2`;
  });

  afterAll(async () => {
    await admin?.end({ timeout: 5 });
  });

  it("places every table of the catalog: copied, or left out with its reason", () => {
    expect(tables.length).toBeGreaterThan(100);
    const unplaced = tables.filter(({ schema, table }) => placementOf(schema, table) === null);
    expect(unplaced.map(({ schema, table }) => `${schema}.${table}`)).toEqual([]);
    for (const { schema, table } of tables) {
      const placed = placementOf(schema, table)!;
      if (!placed.copied) expect(placed.reason.length, `${schema}.${table}`).toBeGreaterThan(10);
    }
  });

  it("copies every table of OneJur's schemas but the vault's and the cache's rows", () => {
    const ours = tables.filter(({ schema }) => (TABLE_SCHEMAS as readonly string[]).includes(schema));
    const left = ours
      .filter(({ schema, table }) => !placementOf(schema, table)!.copied)
      .map((t) => `${t.schema}.${t.table}`);
    expect(left.length).toBeGreaterThan(0);
    for (const name of left) expect(name.startsWith("custody.") || name === "ops.read_cache", name).toBe(true);
  });

  it("carries of auth the logins and their identities alone, never a factor's seed, a session or a token", () => {
    const auth = tables.filter(({ schema }) => schema === "auth").map(({ table }) => table);
    expect(auth).toEqual(expect.arrayContaining([...AUTH_KEPT]));
    const args = dumpArguments(auth);
    for (const table of auth) {
      const kept = (AUTH_KEPT as readonly string[]).includes(table);
      expect(args.includes(`--exclude-table-data=auth.${table}`), table).toBe(!kept);
    }
    for (const table of Object.keys(AUTH_NEVER)) expect(args).toContain(`--exclude-table-data=auth.${table}`);
  });
});
