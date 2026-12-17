"use server";

// The acts of the bills' page and panels (FI-010, FI-023 to FI-036): each through the books' commands, which the
// database checks again; the documents of the books through the documents' door (the purpose books) and read by
// OneJur; every page of the books read again after an act, and the live mark `financeiro` moves the others' screens.
// The document's actions for an entry (readEntryDocumentAction) serve the panel of a new entry too.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readPeople } from "../../../../../domains/casos/index.ts";
import { finishUpload, startUpload } from "../../../../../domains/documentos/index.ts";
import {
  BILL_VIEWS,
  closeBill,
  importBills,
  issueClientPaper,
  payBill,
  renegotiateBill,
  requestBooksReading,
  saveBill,
  savePaymentInfo,
  setBillReminder,
  setReminders,
  splitPayment,
  stopSeries,
  undoBillsImport,
} from "../../../../../domains/financeiro/index.ts";
import { setCostChannel } from "../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import type { Outcome } from "../../../../../ui/read-document.tsx";
import { BILLS_SEARCH_COOKIE, BILLS_SEARCH_MARK, BILLS_SEARCH_MAX, BILLS_SEARCH_SECONDS } from "./search.ts";

const PATH = "/financeiro/contas";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/financeiro", "layout");
  return { code: null };
}

export async function searchBillsAction(form: FormData): Promise<void> {
  const store = await cookies();
  const raw = form.get("busca");
  const query = (typeof raw === "string" ? raw : "").trim().slice(0, BILLS_SEARCH_MAX);
  const next = new URLSearchParams();
  const view = form.get("ver");
  if (typeof view === "string" && (BILL_VIEWS as readonly string[]).includes(view) && view !== "pagar") {
    next.set("ver", view);
  }
  if (query) {
    store.set(BILLS_SEARCH_COOKIE, query, {
      path: PATH,
      maxAge: BILLS_SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", BILLS_SEARCH_MARK);
  } else {
    store.delete({ name: BILLS_SEARCH_COOKIE, path: PATH });
  }
  const address = next.toString();
  redirect(address ? `${PATH}?${address}` : PATH);
}

// ---------- A document of the books, read by OneJur ----------

export async function startBooksFileAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "books", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishBooksFileAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

async function readBooksDocument(
  direction: "pay" | "receive",
  target: "bill" | "entry",
  fileId: string,
): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestBooksReading({ fileId, direction, target });
  return asked.ok ? { ok: true, data: asked.data } : { ok: false, code: asked.code };
}

/** The reading of a bill's document, bound to the way of the money by the page. */
export async function readBillDocumentAction(
  direction: "pay" | "receive",
  fileId: string,
): Promise<Outcome<{ reading: string | null }>> {
  return readBooksDocument(direction, "bill", fileId);
}

/** The reading of an entry's receipt (the panel of a new entry), bound to the way of the money by its page. */
export async function readEntryDocumentAction(
  direction: "pay" | "receive",
  fileId: string,
): Promise<Outcome<{ reading: string | null }>> {
  return readBooksDocument(direction, "entry", fileId);
}

// ---------- The bills ----------

export async function saveBillAction(input: {
  id: string | null;
  fields: Record<string, unknown>;
}): Promise<{ code: string | null; ids: string[] }> {
  const result = await saveBill(input);
  if (!result.ok)
    return {
      code:
        result.code === "invalid"
          ? (Object.keys(result.fields ?? {})[0]
              ?.split(".")
              .at(-1) ?? "invalid")
          : result.code,
      ids: [],
    };
  revalidatePath("/financeiro", "layout");
  return { code: null, ids: result.data.ids };
}

export async function payBillAction(bill: string, fields: Record<string, unknown>): Promise<Settled> {
  return settled(await payBill({ ...fields, bill }));
}

export async function splitPaymentAction(payment: string, fields: Record<string, unknown>): Promise<Settled> {
  return settled(await splitPayment({ ...fields, payment }));
}

export async function renegotiateBillAction(bill: string, fields: Record<string, unknown>): Promise<Settled> {
  return settled(await renegotiateBill({ ...fields, bill }));
}

export async function closeBillAction(
  bill: string,
  how: "cancel" | "write_off",
  _value?: string,
  note?: string,
): Promise<Settled> {
  return settled(await closeBill({ bill, how, reason: note ?? "" }));
}

/**
 * Whom a bill may remind, found in Pessoas by name (the review of 2026-12-17, financeiro-12): the name travels in the
 * request, never in the address, so it stays out of the browser's history, the access logs and a copied link.
 */
export async function findReminderPeopleAction(query: string): Promise<{ person_id: string; name: string }[]> {
  const claims = await currentClaims();
  const typed = typeof query === "string" ? query.trim().slice(0, 80) : "";
  if (!claims || typed.length === 0) return [];
  return readPeople(claims, { view: "todos", query: typed, page: 1, size: 10 })
    .then((people) => people.rows.map((p) => ({ person_id: p.id, name: p.full_name })))
    .catch(() => []);
}

/** "Emitir o recibo" of a bill received (financeiro-17): OneJur issues it with what it already has. */
export async function issueReceiptAction(paper: string): Promise<Settled> {
  return settled(await issueClientPaper({ paper }));
}

export async function billReminderAction(bill: string, fields: Record<string, unknown>): Promise<Settled> {
  return settled(await setBillReminder({ ...fields, bill }));
}

export async function stopSeriesAction(series: string, _value?: string, note?: string): Promise<Settled> {
  return settled(await stopSeries({ series, reason: note ?? "" }));
}

// ---------- How the client pays the firm, and the reminders' switch ----------

export async function savePaymentInfoAction(fields: Record<string, string | null>): Promise<Settled> {
  const result = settled(await savePaymentInfo(fields));
  if (!result.code) revalidatePath("/settings", "layout");
  return result;
}

export async function setRemindersAction(on: boolean): Promise<Settled> {
  const result = settled(await setReminders({ on }));
  if (!result.code) revalidatePath("/settings", "layout");
  return result;
}

// ---------- The old bills ----------

export async function importBillsAction(input: {
  batch: string | null;
  file: string;
  lines: unknown[];
}): Promise<{ code: string | null; batch: string | null; created: number; exists: number; refused: number }> {
  const result = await importBills(input);
  if (!result.ok) return { code: result.code, batch: null, created: 0, exists: 0, refused: 0 };
  revalidatePath("/financeiro", "layout");
  return { code: null, ...result.data };
}

export async function undoImportAction(batch: string, _value?: string, note?: string): Promise<Settled> {
  return settled(await undoBillsImport({ batch, reason: note ?? "" }));
}

/** A bill of marketing given its channel from its own page (MK-038): the same command as Resultados por canal. */
export async function setBillChannelAction(input: {
  kind: "bill" | "entry";
  id: string;
  channel: "ads" | "organic" | "general";
}): Promise<Settled> {
  const result = settled(await setCostChannel(input));
  if (!result.code) revalidatePath("/marketing/resultados");
  return result;
}
