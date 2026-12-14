"use server";

// The acts of the import of a portfolio (parity CA-086 to CA-091): a batch begun, its lines sent a few at a time, its
// cases opened and undone a few lines a call, a batch not begun given up; and the previous system's open deadlines
// brought (TB-044). Each through the cases' commands, which the database checks again (who may, the second factor, the
// visit, the firm).
import { revalidatePath } from "next/cache";
import {
  addImportLines,
  bringDeadlines,
  commitImport,
  discardImport,
  revertImport,
  startImport,
  type DeadlineCounts,
  type ImportProgress,
} from "../../../../../domains/casos/index.ts";

export type Done<T> = { ok: true; data: T } | { ok: false; code: string };

const plain = <T>(answer: { ok: true; data: T } | { ok: false; code: string }): Done<T> =>
  answer.ok ? { ok: true, data: answer.data } : { ok: false, code: answer.code };

export async function startImportAction(input: {
  source: string;
  file: string;
  total: number;
}): Promise<Done<{ batch: string }>> {
  return plain(await startImport(input));
}

export async function addImportLinesAction(batch: string, lines: unknown[]): Promise<Done<{ have: number }>> {
  return plain(await addImportLines({ batch, lines }));
}

export async function commitImportAction(batch: string): Promise<Done<ImportProgress>> {
  const answer = plain(await commitImport({ batch }));
  if (answer.ok && answer.data.done) revalidatePath("/casos");
  return answer;
}

export async function revertImportAction(batch: string): Promise<Done<ImportProgress>> {
  const answer = plain(await revertImport({ batch }));
  if (answer.ok && answer.data.done) revalidatePath("/casos");
  return answer;
}

export async function discardImportAction(batch: string): Promise<Done<null>> {
  const answer = plain(await discardImport({ batch }));
  if (answer.ok) revalidatePath("/casos/importar");
  return answer;
}

export async function bringDeadlinesAction(input: {
  source: string;
  file: string;
  lines: unknown[];
}): Promise<Done<{ batch: string; counts: { lines: number } & DeadlineCounts }>> {
  const answer = plain(await bringDeadlines(input));
  if (answer.ok) {
    revalidatePath("/prazos");
    revalidatePath("/casos/importar");
  }
  return answer;
}
