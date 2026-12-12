"use server";

// The acts of "Abrir um caso à mão" (parity CA-001): the documents that fill the form are reserved, finished and read
// through the documents' and the AI's doors; the address of a CEP is asked from OneJur's server; the case is opened
// through the cases' command, which the database checks again, and the person goes to the case.
import { READ_PERSON_FIELDS } from "@onejur/rules/reading";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { openCase } from "../../../../domains/casos/index.ts";
import { finishUpload, startUpload } from "../../../../domains/documentos/index.ts";
import { requestReading } from "../../../../domains/ia/index.ts";
import { lookupAddress } from "../../../../infra/address.ts";
import type { Outcome } from "../../../../ui/read-document.tsx";
import { SEARCH_COOKIE, SEARCH_MARK, SEARCH_MAX, SEARCH_SECONDS } from "./search.ts";

export async function startCaseReadingAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "reading", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishCaseReadingAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function requestIdentityAction(fileId: string): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestReading({ fileId, reading: "identity" });
  return asked.ok ? { ok: true, data: asked.data } : { ok: false, code: asked.code };
}

export async function requestAddressAction(fileId: string): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestReading({ fileId, reading: "address_proof" });
  return asked.ok ? { ok: true, data: asked.data } : { ok: false, code: asked.code };
}

/** The address of a CEP, or null: the form keeps what was typed. */
export async function lookupCaseCepAction(
  cep: string,
): Promise<{ street: string; district: string; city: string; uf: string } | null> {
  if (typeof cep !== "string") return null;
  const found = await lookupAddress(cep).catch(() => null);
  return found ? { street: found.street, district: found.district, city: found.city, uf: found.uf } : null;
}

export interface OpenState {
  code: string | null;
  /** The fields the database or the form refused. */
  fields: string[];
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Opens the case and goes to it; a refusal comes back to the form, with what was typed kept. */
export async function openCaseAction(_previous: OpenState, form: FormData): Promise<OpenState> {
  let read: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text(form, "read") || "{}");
    if (parsed && typeof parsed === "object") read = parsed as Record<string, unknown>;
  } catch {
    read = {};
  }
  const person = Object.fromEntries(READ_PERSON_FIELDS.map((field) => [field, text(form, field)]));
  const opened = await openCase({
    area: text(form, "area"),
    person: { ...person, email: text(form, "email"), phone: text(form, "phone") },
    read,
    note: text(form, "note"),
  });
  if (!opened.ok) {
    const fields = Object.keys("fields" in opened && opened.fields ? opened.fields : {}).map((path) =>
      path.replace(/^person\./u, ""),
    );
    return { code: opened.code, fields };
  }
  revalidatePath("/casos");
  redirect(`/casos/${opened.data.id}`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const VIEW = /^(?:escritorio|cliente|tribunal|parados|encerrados|novos_mes|ajuizados_mes|encerrados_mes)$/u;
const SIZE = /^(?:50|100)$/u;

/** The list's filter: the view and the area go in the address, what is searched in a cookie of /casos (parity CA-081). */
export async function searchCasesAction(form: FormData): Promise<void> {
  const store = await cookies();
  const query = text(form, "busca").trim().slice(0, SEARCH_MAX);
  const next = new URLSearchParams();
  const view = text(form, "ver");
  const area = text(form, "area");
  if (VIEW.test(view)) next.set("ver", view);
  if (UUID.test(area)) next.set("area", area);
  const type = text(form, "tipo").trim().slice(0, 80);
  if (type) next.set("tipo", type);
  const size = text(form, "por");
  if (SIZE.test(size)) next.set("por", size);
  if (query) {
    store.set(SEARCH_COOKIE, query, {
      path: "/casos",
      maxAge: SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", SEARCH_MARK);
  } else {
    store.delete({ name: SEARCH_COOKIE, path: "/casos" });
  }
  const address = next.toString();
  redirect(address ? `/casos?${address}` : "/casos");
}
