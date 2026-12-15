// The erasures' log outside the vendor (ops.erasure_log; docs/PLANO.md 4.8; parity OP-033, PL-018): each erasure of a
// person, an account or a firm is one object of ids and instant, written once and never replaced, under a key that
// sorts by the erasure's instant, so a restore made from a dump reads the lines later than it and erases again, before
// any read, what that dump still holds (private.erasure_replay). An erasure done after the last dump would otherwise
// live only in the database that was lost.
import type { BackupStore } from "@onejur/storage";
import type { Sql, TransactionSql } from "postgres";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { ERASURES_PREFIX, erasureKey, stampOf, type CopiasEnv } from "./env.ts";

export interface ErasureLine {
  id: string;
  kind: "person" | "account" | "firm";
  firm: string | null;
  subject: string | null;
  done_at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** What one object of the log says, or null for one that is not a line of it. */
export function lineOf(text: string): ErasureLine | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const line = raw as Partial<ErasureLine> & { v?: unknown };
  if (line.v !== 1 || typeof line.id !== "string" || !/^\d{1,18}$/u.test(line.id)) return null;
  if (line.kind !== "person" && line.kind !== "account" && line.kind !== "firm") return null;
  const firm = line.firm ?? null;
  const subject = line.subject ?? null;
  if ((firm !== null && !UUID.test(firm)) || (subject !== null && !UUID.test(subject))) return null;
  if ((line.kind === "firm") !== (subject === null) || (line.kind !== "account" && firm === null)) return null;
  if (typeof line.done_at !== "string" || Number.isNaN(Date.parse(line.done_at))) return null;
  return { id: line.id, kind: line.kind, firm, subject, done_at: line.done_at };
}

/** The text of a line: ids and instant, nothing else. */
export function textOf(line: ErasureLine): string {
  return JSON.stringify({
    v: 1,
    id: line.id,
    kind: line.kind,
    firm: line.firm,
    subject: line.subject,
    done_at: line.done_at,
  });
}

export function erasureLogHandler(env: CopiasEnv): Handler {
  return async ({ job, sql, signal, log }) => {
    const [row] = await sql<{ line: (ErasureLine & { logged: boolean }) | null }[]>`
      select worker.erasure_line(${job.key}::bigint) as line`;
    const line = row?.line;
    if (!line || line.logged) return;
    const key = erasureKey(new Date(line.done_at), String(line.id));
    const bytes = new TextEncoder().encode(textOf({ ...line, id: String(line.id) }));
    const kept = await env.store().write(key, bytes, "application/json", signal);
    // A line already there was written by a try that ended before recording it.
    if (!kept.ok && kept.code !== "exists") {
      if (kept.code === "refused" || kept.code === "invalid_path") throw new PermanentError(`store_${kept.code}`);
      throw Object.assign(new Error(`store_${kept.code}`), { code: `store_${kept.code}` });
    }
    log("erasure_logged", { line: line.id });
    return async (tx: TransactionSql) => {
      await tx`select worker.erasure_logged(${job.key}::bigint, ${key})`;
    };
  };
}

/**
 * The lines of the log from an instant on, in the order they were done (a margin before the dump's start is the
 * caller's: replaying an erasure the copy already holds changes nothing). Lines that do not read are counted apart.
 */
export async function linesSince(
  store: BackupStore,
  since: Date,
  signal?: AbortSignal,
): Promise<{ lines: ErasureLine[]; unreadable: number }> {
  const listed = await store.list(ERASURES_PREFIX, `${ERASURES_PREFIX}${stampOf(since)}`, signal);
  if (!listed.ok) throw new PermanentError(`log_${listed.code}`);
  const lines: ErasureLine[] = [];
  let unreadable = 0;
  for (const object of listed.objects) {
    const read = await store.read(object.path, signal);
    const line = read.ok ? lineOf(new TextDecoder().decode(read.bytes)) : null;
    if (line) lines.push(line);
    else unreadable += 1;
  }
  lines.sort((a, b) => Date.parse(a.done_at) - Date.parse(b.done_at) || Number(a.id) - Number(b.id));
  return { lines, unreadable };
}

/** Each line done again in the restored copy, before anything reads it. Answers how many did something. */
export async function replay(
  sql: Sql,
  lines: readonly ErasureLine[],
): Promise<{ replayed: number; absent: number; already: number }> {
  const counts = { replayed: 0, absent: 0, already: 0 };
  for (const line of lines) {
    const [row] = await sql<{ r: "replayed" | "absent" | "already" }[]>`
      select private.erasure_replay(${line.kind}, ${line.firm}::uuid, ${line.subject}::uuid) as r`;
    if (row) counts[row.r] += 1;
  }
  return counts;
}
