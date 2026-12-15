// The nightly copy of the firms' files outside the vendor (ops.files_sync; docs/PLANO.md 4.5 line 34 and 4.8; parity
// OP-034, PL-019): each file a firm keeps is read through Storage's S3 key, encrypted to the copies' two public keys and
// kept outside under its own path, and the copy of each file that left the firm (taken back, rejected, a person's data
// erased, a firm deleted) is removed there, so an erasure reaches the copy. Page by page, a file recorded as it is
// copied; a run that passes its time stops between two files and the next run goes on. A file Storage no longer has is
// counted and left; the provider out stops the run, tried again.
import { Readable } from "node:stream";
import type { TransactionSql } from "postgres";
import { failureCode } from "../../../infra/worker/runtime.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { collect, encryptor, fileKey, type CopiasEnv } from "./env.ts";
import { kinds } from "./kinds.ts";

const PAGE = 100;
/** How long a run works before it leaves the rest to the next: well inside its lease of an hour. */
const BUDGET_MS = 45 * 60 * 1000;

const failed = (code: string) => Object.assign(new Error(code), { code });

interface ToSync {
  file_id: string;
  bucket: string;
  path: string;
  bytes: string;
  mime: string;
}

/** One file's bytes encrypted by age to the copies' keys. */
export async function encryptBytes(env: CopiasEnv, bytes: Uint8Array): Promise<Uint8Array> {
  const age = encryptor(env);
  const [out, exit] = await Promise.all([
    collect(age.stdout),
    age.exited,
    new Promise<void>((resolve) => {
      age.stdin!.on("error", () => resolve());
      Readable.from([Buffer.from(bytes)])
        .pipe(age.stdin!)
        .on("finish", () => resolve());
    }),
  ]);
  if (exit.code !== 0) throw failed("encrypt_failed");
  return out;
}

export function filesHandler(env: CopiasEnv): Handler {
  return async ({ job, sql, signal, log }) => {
    const [started] = await sql<{ run: string }[]>`select worker.backup_run_start('files', ${job.id}) as run`;
    const run = String(started!.run);
    const begun = Date.now();
    const counts = { copied: 0, removed: 0, missing: 0 };
    let bytes = 0;
    let more = false;
    try {
      const store = env.store();
      // What left the firms first: their copies go before anything new is sent.
      for (;;) {
        const gone = await sql<{ file_id: string; object_key: string }[]>`
          select * from worker.files_to_unsync(${PAGE})`;
        for (const one of gone) {
          const removed = await store.remove([one.object_key], signal);
          if (!removed.ok)
            throw removed.code === "refused" ? new PermanentError("store_refused") : failed(`store_${removed.code}`);
          await sql`select worker.file_unsynced(${one.file_id}::uuid)`;
          counts.removed += 1;
        }
        if (gone.length < PAGE) break;
        if (Date.now() - begun > BUDGET_MS || signal.aborted) {
          more = true;
          break;
        }
      }
      let after: string | null = null;
      while (!more) {
        const due: ToSync[] = await sql<ToSync[]>`
          select * from worker.files_to_sync(${after}::uuid, ${PAGE})`;
        for (const one of due) {
          if (Date.now() - begun > BUDGET_MS || signal.aborted) {
            more = true;
            break;
          }
          after = one.file_id;
          const read = await env.files(one.bucket).read(one.path, signal);
          if (!read.ok && read.code === "not_found") {
            counts.missing += 1;
            continue;
          }
          if (!read.ok)
            throw read.code === "refused" ? new PermanentError("files_refused") : failed(`files_${read.code}`);
          const key = fileKey(one.bucket, one.path);
          const sealed = await encryptBytes(env, read.bytes);
          const kept = await store.write(key, sealed, "application/octet-stream", signal);
          // Written by a run that ended before recording it: the copy is there.
          if (!kept.ok && kept.code !== "exists")
            throw kept.code === "refused" ? new PermanentError("store_refused") : failed(`store_${kept.code}`);
          await sql`
            select worker.file_synced(${one.file_id}::uuid, ${one.bucket}, ${one.path}, ${key}, ${sealed.byteLength}, ${run}::bigint)`;
          counts.copied += 1;
          bytes += sealed.byteLength;
        }
        if (due.length < PAGE) break;
      }
      log("files_done", { run, ...counts, more });
      return async (tx: TransactionSql) => {
        const facts = { bytes, counts: { ...counts, more } };
        await tx`select worker.backup_run_end(${run}::bigint, null, ${tx.json(facts as never)}::jsonb, false)`;
        // What the time left for later runs at once, after this one.
        if (more) await tx`select private.enqueue('ops.files_sync', '', null, '{}'::jsonb)`;
      };
    } catch (error) {
      const code = failureCode(error);
      const last =
        error instanceof PermanentError ||
        job.attempts >= (kinds.find((k) => k.kind === "ops.files_sync")?.maxAttempts ?? 1);
      const facts = { bytes, counts };
      await sql`select worker.backup_run_end(${run}::bigint, ${code}, ${sql.json(facts as never)}::jsonb, ${last})`.catch(
        () => undefined,
      );
      log("files_failed", { run, code, last, ...counts });
      throw error;
    }
  };
}
