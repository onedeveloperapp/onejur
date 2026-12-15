// The handlers of the team's part "vagas" (docs/PLANO.md 4.5, F11): the reading of a résumé without its picture
// (TR-069) and the copy of a résumé sent in the WhatsApp conversation (TR-072). Joined by handlers.ts.
import { createHash } from "node:crypto";
import { docxText } from "@onejur/documents/docx-text";
import { pdfWithoutImages } from "@onejur/documents/resume";
import { RESUME_TASK, resumeBriefing, resumeMarksOf, type Criterion } from "@onejur/rules/vaga";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler, type JobContext } from "../../../infra/worker/types.ts";
import { kinds } from "./kinds.vagas.ts";

type Json = Parameters<TransactionSql["json"]>[0];

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** The most of a résumé's words a reading takes. */
const WORDS_MOST = 30_000;

interface ReadTarget {
  org_id: string;
  candidate_id: string;
  file_state: "reserved" | "stored" | "rejected" | null;
  bucket: string | null;
  path: string | null;
  mime: string | null;
  sha256: string | null;
  criteria: Criterion[];
}

interface CopyTarget {
  org_id: string;
  file_id: string;
  bucket: string;
  path: string;
  source_bucket: string;
  source_path: string;
  sha256: string;
  mime: string;
}

const tries = (kind: string) => kinds.find((k) => k.kind === kind)?.maxAttempts ?? 3;

/** A run that failed: tried again while tries are left, else kept as the code the card says. */
function lastTry(ctx: JobContext, code: string): void {
  if (ctx.job.attempts < tries(ctx.job.kind)) throw new Error(`resume_${code}`.slice(0, 60));
}

/** The résumé as the model may receive it: a PDF with its images blanked, a Word document as its words alone. */
async function prepared(
  mime: string,
  bytes: Uint8Array,
  briefing: string,
): Promise<
  | {
      ok: true;
      message: {
        role: "user";
        content: string;
        attachments?: { kind: "document"; mime: string; dataBase64: string }[];
      };
    }
  | { ok: false; code: string }
> {
  if (mime === "application/pdf") {
    const blanked = await pdfWithoutImages(bytes);
    if (!blanked.ok) return { ok: false, code: blanked.code };
    return {
      ok: true,
      message: {
        role: "user",
        content: briefing,
        attachments: [
          { kind: "document", mime: "application/pdf", dataBase64: Buffer.from(blanked.bytes).toString("base64") },
        ],
      },
    };
  }
  if (mime === DOCX) {
    const words = docxText(bytes, WORDS_MOST);
    if (!words) return { ok: false, code: "unreadable" };
    return { ok: true, message: { role: "user", content: `${briefing}\n\nCurrículo:\n${words}` } };
  }
  return { ok: false, code: "type_not_allowed" };
}

export const handlers: Record<string, Handler> = {
  "work.resume_read": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: ReadTarget | null }[]>`select worker.resume_read_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const finish =
      (marks: { criterion: string; state: string; excerpt: string }[], code: string | null, runId: string | null) =>
      async (tx: TransactionSql) => {
        const [done] = await tx<{ s: string }[]>`
          select worker.resume_read_save(${id}::uuid, ${runId}::uuid, ${tx.json(marks as Json)}::jsonb, ${code}) as s`;
        ctx.log("resume_read", { candidate: id, outcome: done?.s, code });
      };
    if (!target.file_state || !target.bucket || !target.path) return finish([], "file_missing", null);
    if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 3_000));
    if (target.file_state === "rejected") return finish([], "file_rejected", null);
    const criteria = target.criteria ?? [];
    if (criteria.length === 0) return finish([], null, null);
    const file = await objectReader(target.bucket).read(target.path, ctx.signal);
    if (!file.ok && file.code === "not_found") return finish([], "file_missing", null);
    if (!file.ok) throw storeFailure(file.code);
    // A file that cannot be prepared without the person's picture is never sent (Lei 9.029/1995; LGPD, art. 11).
    const ready = await prepared((target.mime ?? "").toLowerCase(), file.bytes, resumeBriefing(criteria));
    if (!ready.ok) return finish([], ready.code, null);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: RESUME_TASK,
      // Hashed for the record: the criteria and the file's own hash, never its bytes nor the person's name.
      input: { criterios: criteria.map((criterion) => criterion.text), arquivo: target.sha256 },
      messages: [ready.message],
      subjectType: "candidate",
      subjectId: id,
      requestedBy: null,
    });
    const runId = "runId" in result && result.runId ? result.runId : null;
    if (result.kind === "refused") return finish([], "reading_refused", runId);
    if (result.kind === "failed") {
      lastTry(ctx, result.code);
      return finish([], "reading_failed", runId);
    }
    // An answer held for a person or only watched enters nothing: the card says OneJur did not read it.
    if (result.approval || result.shadow) return finish([], "reading_held", runId);
    const marks = resumeMarksOf(result.output, criteria).map((mark) => ({
      criterion: mark.criterionId,
      state: mark.state,
      excerpt: mark.excerpt,
    }));
    return finish(marks, null, runId);
  },

  "work.resume_from_conversation": async (ctx) => {
    const id = ctx.job.key;
    const source = typeof ctx.job.payload.file === "string" ? ctx.job.payload.file : null;
    if (!source) return;
    const [row] = await ctx.sql<{ t: CopyTarget | null }[]>`
      select worker.resume_copy_reserve(${id}::uuid, ${source}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const original = await objectReader(target.source_bucket).read(target.source_path, ctx.signal);
    if (!original.ok && original.code === "not_found") return;
    if (!original.ok) throw storeFailure(original.code);
    const sha256 = createHash("sha256").update(original.bytes).digest("hex");
    const kept = await objectReader(target.bucket).write(target.path, original.bytes, target.mime, ctx.signal);
    if (!kept.ok) throw storeFailure(kept.code);
    return async (tx: TransactionSql) => {
      const [done] = await tx<{ s: string }[]>`
        select worker.resume_copy_joined(${id}::uuid, ${target.file_id}::uuid, ${source}::uuid, ${sha256},
          ${original.bytes.byteLength}) as s`;
      ctx.log("resume_from_conversation", { candidate: id, outcome: done?.s });
    };
  },
};
