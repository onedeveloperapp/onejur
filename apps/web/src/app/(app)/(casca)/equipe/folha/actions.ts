"use server";

// The acts of the month's payroll (parity TR-065, TR-066): the accountant's report through the documents' door (the
// purpose payroll) and read by OneJur, a line of the month, and its closing, each through the team's commands, which
// the database checks again (who enters in the books, the open month, the open books); the payroll's page and the
// books read again after an act.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import { closePayroll, requestPayrollReading, savePayrollLine } from "../../../../../domains/equipe/index.ts";
import type { Outcome } from "../../../../../ui/read-document.tsx";

function codeOf(result: { code: string; fields?: Record<string, string> }): string {
  return result.code === "invalid"
    ? (Object.keys(result.fields ?? {})[0]
        ?.split(".")
        .at(-1) ?? "invalid")
    : result.code;
}

export async function startPayrollFileAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "payroll", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishPayrollFileAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

/** The reading of the report, bound to the month by the page. */
export async function readPayrollAction(month: string, fileId: string): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestPayrollReading({ month, fileId });
  if (!asked.ok) return { ok: false, code: codeOf(asked) };
  revalidatePath("/equipe/folha");
  return { ok: true, data: asked.data };
}

export async function saveLineAction(input: {
  line: string;
  fields: Record<string, unknown>;
}): Promise<{ code: string | null }> {
  const result = await savePayrollLine(input);
  if (!result.ok) return { code: codeOf(result) };
  revalidatePath("/equipe", "layout");
  return { code: null };
}

export async function closeAction(input: {
  month: string;
  payOn: string;
}): Promise<{ code: string | null; bills: number }> {
  const result = await closePayroll(input);
  if (!result.ok) return { code: codeOf(result), bills: 0 };
  revalidatePath("/equipe", "layout");
  revalidatePath("/financeiro", "layout");
  return { code: null, bills: result.data.bills };
}
