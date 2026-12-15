"use server";

// The acts of the books' reports (FI-070, FI-072, FI-073, FI-075): the closing and the reopening of a month, the
// budget, the invoice the firm issued, the package sent to the accountant and the accountant of the settings' card,
// each through the books' commands, which the database checks again. The books' pages are read again after an act; the
// live mark `financeiro` moves the others' screens.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import {
  closeMonth,
  readInvoice,
  recordInvoice,
  removeAccountant,
  reopenMonth,
  saveAccountant,
  saveBudget,
  sendPackage,
} from "../../../../../domains/financeiro/index.ts";
import type { ReportsActState } from "../../../../../domains/financeiro/client.relatorios.ts";
import type { Outcome } from "../../../../../ui/read-document.tsx";

function settled(result: { ok: true } | { ok: false; code: string }): ReportsActState {
  if (!result.ok) return { code: result.code, done: false };
  revalidatePath("/financeiro", "layout");
  return { code: null, done: true };
}

/** "2026-11" of "2026-11-01". */
const monthOf = (month: string) => month.slice(0, 7);

export async function closeMonthAction(month: string): Promise<ReportsActState> {
  return settled(await closeMonth({ month: monthOf(month) }));
}

export async function reopenMonthAction(month: string, reason: string): Promise<ReportsActState> {
  return settled(await reopenMonth({ month: monthOf(month), reason }));
}

export async function saveBudgetAction(
  month: string,
  months: number,
  rows: { category: string; cents: number }[],
): Promise<ReportsActState> {
  return settled(await saveBudget({ month: monthOf(month), months, rows }));
}

export async function recordInvoiceAction(
  entry: string,
  fields: { number: string; issuedOn: string; cents: number | null; taker: string; code: string; file: string | null },
): Promise<ReportsActState> {
  return settled(await recordInvoice({ entry, ...fields }));
}

/** The invoice's PDF or photo reserved as a document of the books (purpose books), for OneJur to read (FI-073). */
export async function startInvoiceReadingAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "books", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishInvoiceReadingAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function requestInvoiceReadingAction(
  entry: string,
  fileId: string,
): Promise<Outcome<{ reading: string | null }>> {
  const asked = await readInvoice({ entry, file: fileId });
  return asked.ok ? { ok: true, data: asked.data } : { ok: false, code: asked.code };
}

export async function sendPackageAction(month: string): Promise<ReportsActState> {
  return settled(await sendPackage({ month: monthOf(month) }));
}

export async function saveAccountantAction(fields: {
  name: string;
  email: string;
  office: string;
  crc: string;
}): Promise<ReportsActState> {
  return settled(await saveAccountant(fields));
}

export async function removeAccountantAction(): Promise<ReportsActState> {
  return settled(await removeAccountant({}));
}
