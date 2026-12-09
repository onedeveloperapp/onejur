// The commands of the firm's files (parity CA-055; docs/PLANO.md 4.3). The bytes never pass through the app: a person
// reserves the upload, the app signs an address for the reserved path, the browser PUTs the bytes there (putSigned,
// @onejuri/storage/put) and says so, and the worker measures what arrived. A page's "use server" file calls these.
import type { TransactionSql } from "postgres";
import { z } from "zod";
import { action, type ActionContext, type Envelope } from "../../infra/action.ts";
import { objectStore } from "../../infra/storage.ts";

export const reserveSchema = z.object({
  purpose: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/u),
  name: z.string().trim().min(1).max(200),
  mime: z.string().max(120),
  bytes: z.number().int().positive(),
});

export interface Reserved {
  fileId: string;
  bucket: string;
  path: string;
  reservedUntil: Date;
}

/** The reservation itself, in the command's transaction: the database checks the firm, the purpose, the type, the size. */
export async function reserveWork(input: z.infer<typeof reserveSchema>, { tx }: Pick<ActionContext, "tx">) {
  const [row] = await tx<{ file_id: string; bucket: string; path: string; reserved_until: Date }[]>`
    select * from api.file_reserve(${input.purpose}, ${input.name}, ${input.mime}, ${input.bytes})`;
  if (!row) throw new Error("file_reserve_empty");
  return {
    fileId: row.file_id,
    bucket: row.bucket,
    path: row.path,
    reservedUntil: row.reserved_until,
  } satisfies Reserved;
}

export const reserveUpload = action(reserveSchema, reserveWork);

export interface StartedUpload {
  fileId: string;
  /** Where the browser PUTs the bytes, with no key; it lives two hours and never replaces a stored file. */
  uploadUrl: string;
  reservedUntil: Date;
}

/**
 * Reserves the upload and signs its address. The signature comes after the reservation committed: when Storage does
 * not answer, the reservation stays and expires by itself, with nothing to undo.
 */
export async function startUpload(input: unknown): Promise<Envelope<StartedUpload>> {
  const reserved = await reserveUpload(input);
  if (!reserved.ok) return reserved;
  const signed = await objectStore(reserved.data.bucket).signUpload(reserved.data.path);
  if (!signed.ok) return { ok: false, code: signed.code === "unavailable" ? "storage_unavailable" : "storage_refused" };
  return {
    ok: true,
    data: { fileId: reserved.data.fileId, uploadUrl: signed.url, reservedUntil: reserved.data.reservedUntil },
    marks: reserved.marks,
  };
}

export const finishSchema = z.object({ fileId: z.uuid() });

/** The bytes reached the address: the worker measures them now. Answers measuring, stored or rejected. */
export async function finishWork(input: z.infer<typeof finishSchema>, { tx }: { tx: TransactionSql }) {
  const [row] = await tx<{ state: "measuring" | "stored" | "rejected" }[]>`
    select api.file_finish(${input.fileId}) as state`;
  return row?.state ?? "measuring";
}

export const finishUpload = action(finishSchema, finishWork);
