import { measureFile } from "@onejur/documents/measure";
import type { TransactionSql } from "postgres";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface Measured {
  sha256: string | null;
  bytes: number | null;
  mime: string | null;
  pages: number | null;
  width?: number | null;
  height?: number | null;
  reason: "not_uploaded" | "too_large" | null;
}

const measured = (fileId: string, m: Measured) => async (tx: TransactionSql) => {
  await tx`select worker.file_measured(${fileId}, ${m.sha256}, ${m.bytes}, ${m.mime}, ${m.pages}, ${m.reason},
    ${m.width ?? null}, ${m.height ?? null})`;
};

export const handlers: Record<string, Handler> = {
  // The size first, from the object's record: a file over its purpose's limit is rejected unread. Then the bytes,
  // measured here and judged by the database in the transaction that ends the job.
  "docs.file_measure": async ({ job, sql, signal, log }) => {
    const [file] = await sql<{ bucket: string; path: string; max_bytes: string }[]>`
      select bucket, path, max_bytes from worker.file_measuring(${job.key})`;
    if (!file) return; // gone, or measured already
    const store = objectReader(file.bucket);
    const info = await store.info(file.path, signal);
    if (!info.ok && info.code === "not_found")
      return measured(job.key, { sha256: null, bytes: null, mime: null, pages: null, reason: "not_uploaded" });
    if (!info.ok) throw storeFailure(info.code);
    if (info.bytes > Number(file.max_bytes))
      return measured(job.key, { sha256: null, bytes: info.bytes, mime: null, pages: null, reason: "too_large" });
    const read = await store.read(file.path, signal);
    if (!read.ok && read.code === "not_found")
      return measured(job.key, { sha256: null, bytes: null, mime: null, pages: null, reason: "not_uploaded" });
    if (!read.ok) throw storeFailure(read.code);
    const measure = await measureFile(read.bytes);
    log("file_measured", { file: job.key, bytes: measure.bytes, mime: measure.detectedMime, pages: measure.pages });
    return measured(job.key, {
      sha256: measure.sha256,
      bytes: measure.bytes,
      mime: measure.detectedMime,
      pages: measure.pages,
      width: measure.width,
      height: measure.height,
      reason: null,
    });
  },

  "docs.expire_reservation":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.reservation_expire(${job.key})`;
    },

  "docs.take_back_upload":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.file_take_back(${job.key})`;
    },
};
