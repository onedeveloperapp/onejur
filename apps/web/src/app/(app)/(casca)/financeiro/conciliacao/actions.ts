"use server";

// The acts of the conciliation's page (FI-014 to FI-022): a statement begun, its lines sent a page at a time and
// finished, a PDF sent as a document of the books, a statement removed, a line decided or undone; each through the
// books' commands, which the database checks again. The books' pages are read again after an act; the live mark
// `financeiro` moves the others' screens and the decisions OneJur makes after it.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import {
  addStatementLines,
  beginStatement,
  decideLine,
  finishStatement,
  removeStatement,
  undoLine,
} from "../../../../../domains/financeiro/index.ts";

type Outcome<T> = ({ ok: true } & T) | { ok: false; code: string };

const fresh = () => revalidatePath("/financeiro", "layout");

export async function beginStatementAction(fields: unknown): Promise<Outcome<{ id: string; already: boolean }>> {
  const result = await beginStatement(fields);
  if (!result.ok) return { ok: false, code: result.code };
  if (!result.data.id) return { ok: false, code: "failed" };
  fresh();
  return { ok: true, id: result.data.id, already: result.data.already };
}

export async function addLinesAction(
  statement: string,
  lines: unknown,
): Promise<Outcome<{ added: number; known: number; repeated: number; outside: number }>> {
  const result = await addStatementLines({ statement, lines });
  if (!result.ok) return { ok: false, code: result.code };
  return { ok: true, ...result.data };
}

export async function finishStatementAction(statement: string): Promise<Outcome<object>> {
  const result = await finishStatement({ statement });
  if (!result.ok) return { ok: false, code: result.code };
  fresh();
  return { ok: true };
}

/** A statement's PDF: its upload reserved as a document of the books and its address signed. */
export async function startStatementPdfAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "books_statement", ...file });
  if (!started.ok) return { ok: false, code: started.code };
  return { ok: true, fileId: started.data.fileId, uploadUrl: started.data.uploadUrl };
}

export async function finishStatementPdfAction(fileId: string): Promise<Outcome<object>> {
  const finished = await finishUpload({ fileId });
  if (!finished.ok) return { ok: false, code: finished.code };
  return { ok: true };
}

export async function removeStatementAction(
  statement: string,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  const result = await removeStatement({ statement, reason: note ?? "" });
  if (!result.ok) return { code: result.code };
  fresh();
  return { code: null };
}

export async function decideLineAction(fields: Record<string, unknown>): Promise<{ code: string | null }> {
  const result = await decideLine(fields);
  if (!result.ok) return { code: result.code };
  fresh();
  return { code: null };
}

export async function undoLineAction(line: string): Promise<{ code: string | null }> {
  const result = await undoLine({ line });
  if (!result.ok) return { code: result.code };
  fresh();
  return { code: null };
}
