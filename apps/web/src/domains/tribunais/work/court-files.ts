// The files of a filing where OneJur's browser runs (parity TB-091, TB-092; D53): a package's file read from the store by
// the address the robot is handed (`store:<bucket>:<path>`), and what the court gave kept as OneJur's own (the summary
// held, the court's receipt), reserved under the submission, written and measured.
import { measureFile } from "@onejur/documents/measure";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import type { JobContext } from "../../../infra/worker/types.ts";
import type { ToSend } from "../robot/facts.ts";

export const STORE = "store:";

export type SentItem = ToSend["items"][number] & { bucket: string; mime: string };

/** A file the browser kept (the summary held, the court's receipt): reserved, written, measured. */
export async function keepFile(
  ctx: JobContext,
  submission: string,
  claim: number,
  purpose: "filing_screen" | "filing_receipt",
  bytes: Uint8Array | null,
): Promise<string | null> {
  if (!bytes || bytes.byteLength === 0) return null;
  const mime = purpose === "filing_screen" ? "image/png" : "application/pdf";
  const name = purpose === "filing_screen" ? "resumo-do-tribunal.png" : "recibo-do-tribunal.pdf";
  const [spot] = await ctx.sql<{ file_id: string; path: string }[]>`
    select * from worker.screen_file_reserve(${submission}::uuid, ${claim}, ${purpose}, ${mime}, ${bytes.byteLength},
      ${name})`;
  if (!spot) return null;
  const wrote = await objectReader().write(spot.path, bytes, mime, ctx.signal);
  if (!wrote.ok) throw storeFailure(wrote.code);
  const m = await measureFile(bytes);
  await ctx.sql`select worker.file_measured(${spot.file_id}::uuid, ${m.sha256}, ${m.bytes}, ${m.detectedMime}, ${m.pages})`;
  return spot.file_id;
}

/** The bytes of a file of the package, read from the store where the browser runs. */
export async function readStored(url: string, signal: AbortSignal): Promise<Uint8Array | null> {
  if (!url.startsWith(STORE)) return null;
  const rest = url.slice(STORE.length);
  const cut = rest.indexOf(":");
  const read = await objectReader(rest.slice(0, cut)).read(rest.slice(cut + 1), signal);
  return read.ok ? read.bytes : null;
}
