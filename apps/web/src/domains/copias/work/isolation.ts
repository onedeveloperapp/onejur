// What the drill reads in the restored copy (docs/PLANO.md 4.8; parity OP-A12): that the tables the dump carried came
// back with rows where the catalog had them, and that two firms stay apart under the copy's own policies, the idea of
// the pgTAP fixture tests.two_firms(): a person of firm A, signed in at aal2 as the server signs them, sees no row of
// another firm in any firm table; nor does a person of firm B; and a person of no firm sees nothing. Counts and table
// names only, never a row.
import { randomUUID } from "node:crypto";
import type { Sql } from "postgres";
import { TABLE_SCHEMAS } from "./plan.ts";

export interface IsolationResult {
  ok: boolean;
  /** The firms the check signed in as (up to two), and the person of no firm. */
  firms: number;
  /** The firm tables read as each one. */
  tables: number;
  /** The firm tables a signed-in person may not read at all (no grant): closed, which is isolated too. */
  closed: number;
  /** The tables where somebody saw a row of another firm. */
  leaks: string[];
  /** The tables a read failed on for another reason than a refusal. */
  failed: string[];
}

interface FirmTable {
  name: string;
  key: string;
}

const quoted = (name: string): string =>
  name
    .split(".")
    .map((part) => `"${part.replace(/"/gu, '""')}"`)
    .join(".");

/** Every firm table of OneJur's schemas: an org_id column, or the firms themselves. */
async function firmTables(sql: Sql): Promise<FirmTable[]> {
  const rows = await sql<{ name: string; key: string }[]>`
    select n.nspname || '.' || c.relname as name,
           case when (n.nspname, c.relname) = ('core', 'firms') then 'id' else 'org_id' end as key
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and not c.relispartition and n.nspname = any (${[...TABLE_SCHEMAS]}::text[])
      and ((n.nspname, c.relname) = ('core', 'firms')
           or exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'org_id' and not a.attisdropped))
    order by 1`;
  return rows;
}

/**
 * Reads every firm table as one person (their claims at aal2 and the role `authenticated`, as the server's own
 * transaction does), each table behind a savepoint: a refusal is a closed table, another failure is said.
 */
async function readAs(
  sql: Sql,
  person: string,
  firm: string | null,
  tables: readonly FirmTable[],
): Promise<{ leaks: string[]; failed: string[]; closed: number }> {
  const out = { leaks: [] as string[], failed: [] as string[], closed: 0 };
  const claims = JSON.stringify({ sub: person, role: "authenticated", aal: "aal2", session_id: randomUUID() });
  await sql
    .begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${claims}, true), set_config('app.firm', '', true),
                      set_config('app.operator', '', true), set_config('app.visit', '', true),
                      set_config('statement_timeout', '120s', true)`;
      await tx`set local role authenticated`;
      for (const table of tables) {
        try {
          const [row] = await tx.savepoint(
            (sp) =>
              sp.unsafe(
                // A row of no firm (the platform's own, read by every firm) is no leak; another firm's is.
                `select count(*) filter (where ${table.key} is not null and ${table.key} is distinct from $1::uuid)::int as foreign from ${quoted(table.name)}`,
                [firm],
              ) as unknown as Promise<{ foreign: number }[]>,
          );
          if ((row?.foreign ?? 0) > 0) out.leaks.push(table.name);
        } catch (error) {
          if ((error as { code?: string }).code === "42501") out.closed += 1;
          else out.failed.push(table.name);
        }
      }
      // Nothing of the copy changes: the reads end with the transaction.
      throw Object.assign(new Error("rollback"), { rollback: true });
    })
    .catch((error: unknown) => {
      if (!(error as { rollback?: boolean }).rollback) throw error;
    });
  return out;
}

/** Two firms apart, and nobody else reading either (docs/PLANO.md 4.8). */
export async function isolationCheck(sql: Sql): Promise<IsolationResult> {
  const tables = await firmTables(sql);
  const people = await sql<{ org_id: string; user_id: string }[]>`
    select distinct on (m.org_id) m.org_id, m.user_id
    from core.memberships m
    order by m.org_id, m.user_id
    limit 2`;
  const result: IsolationResult = {
    ok: true,
    firms: people.length,
    tables: tables.length,
    closed: 0,
    leaks: [],
    failed: [],
  };
  const who: { person: string; firm: string | null }[] = [
    ...people.map((p) => ({ person: p.user_id, firm: p.org_id })),
    // A person of no firm: an id no login has.
    { person: randomUUID(), firm: null },
  ];
  for (const one of who) {
    const read = await readAs(sql, one.person, one.firm, tables);
    result.leaks.push(...read.leaks.filter((t) => !result.leaks.includes(t)));
    result.failed.push(...read.failed.filter((t) => !result.failed.includes(t)));
    result.closed = Math.max(result.closed, read.closed);
  }
  result.ok = result.leaks.length === 0 && result.failed.length === 0 && tables.length > 0;
  return result;
}

/**
 * The tables the dump carried, checked in the copy: each one there, and with rows where the catalog estimated some
 * at the dump. Answers how many came back and which did not.
 */
export async function censusCheck(
  sql: Sql,
  census: Readonly<Record<string, number>>,
): Promise<{ restored: number; missing: string[]; empty: string[] }> {
  const present = new Set(
    (
      await sql<{ name: string }[]>`
        select n.nspname || '.' || c.relname as name
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p') and not c.relispartition and n.nspname = any (${[...TABLE_SCHEMAS]}::text[])`
    ).map((r) => r.name),
  );
  const missing: string[] = [];
  const empty: string[] = [];
  let restored = 0;
  for (const [name, estimate] of Object.entries(census)) {
    if (!present.has(name)) {
      missing.push(name);
      continue;
    }
    restored += 1;
    // An estimate of a few rows may be stale: only a table the catalog counted in tens is expected to have one.
    if (estimate >= 10) {
      const [row] = (await sql.unsafe(`select exists (select 1 from ${quoted(name)}) as any`)) as unknown as {
        any: boolean;
      }[];
      if (!row?.any) empty.push(name);
    }
  }
  return { restored, missing: missing.sort(), empty: empty.sort() };
}
