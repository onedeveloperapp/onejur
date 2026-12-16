import { DOCX_MIME } from "@onejur/documents/detect";
import { docxText } from "@onejur/documents/docx-text";
import type { TransactionSql } from "postgres";
import { readPdfPaper, type PdfPaperReading } from "@onejur/documents/letterhead";
import { docxFonts, docxPageMargins, letterheadPagesDocx, missingFonts } from "@onejur/documents/letterhead-docx";
import { measureFile } from "@onejur/documents/measure";
import { SCRIPT_TASK, scriptOf } from "@onejur/rules/area-script";
import { PERSONALITY_TASK, personalityOutputOf } from "@onejur/rules/personality";
import { runForJob } from "../../../infra/ai.ts";
import { officeConverter } from "../../../infra/office.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import { readSiteText } from "../../../infra/site-text.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { workerVault } from "../../../infra/vault.ts";
import { DeferError, PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { kinds } from "./kinds.ts";

/** The tries of a letterhead's copy: on the last, a suite that never answered is said to the person as such. */
const LETTERHEAD_TRIES = kinds.find((kind) => kind.kind === "core.letterhead_convert")?.maxAttempts ?? 3;

/** Why OneJur could not copy a letterhead, as the database keeps it. */
type LetterheadProblem =
  | "source_rejected"
  | "source_missing"
  | "type_not_allowed"
  | "not_pdf"
  | "not_docx"
  | "empty"
  | "refused"
  | "unavailable"
  | "too_heavy";

export const handlers: Record<string, Handler> = {
  "core.support_request":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.support_request_send(${job.key})`;
    },

  "core.support_access_lapse":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.support_access_lapse(${job.key})`;
    },

  "ops.support_visit_lapse":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.support_visit_lapse(${job.key})`;
    },

  "core.data_request_due":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.data_request_due(${job.key})`;
    },

  "core.connection_expire":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.connection_expire(${job.key})`;
    },

  // The firm's letterhead copied as its paper (parity ID-033, IA-062; the owner of ONE, 2026-11-25: copy, never draw
  // again). Of a PDF, its first two pages with the text of a document taken out; of a Word document, its body emptied
  // and made a PDF by the office suite, never written closer to the edges than the document's own margins. The paper's
  // place is reserved before its bytes are written, and its measure and the letterhead's record go in the job's last
  // transaction. Nothing of the firm's paper reaches a log: ids and codes only.
  "core.letterhead_convert": async ({ job, sql, signal, log }) => {
    const org = job.key;
    const [target] = await sql<
      {
        source_file_id: string;
        path: string;
        mime: string;
        file_state: string;
        rejected_reason: string | null;
        paper_most: string;
      }[]
    >`select * from worker.letterhead_target(${org}::uuid)`;
    if (!target) return;
    if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 5_000));
    const source = target.source_file_id;
    const fail = (problem: LetterheadProblem) => {
      log("letterhead_failed", { org, problem });
      return async (tx: TransactionSql) => {
        await tx`select worker.letterhead_converted(${org}::uuid, ${source}::uuid, null, null, ${problem})`;
      };
    };
    if (target.file_state === "rejected") return fail("source_rejected");

    const store = objectReader();
    const read = await store.read(target.path, signal);
    if (!read.ok) {
      if (read.code === "not_found") return fail("source_missing");
      throw new Error(`storage_${read.code}`);
    }
    const last = job.attempts >= LETTERHEAD_TRIES;
    let reading: PdfPaperReading;
    let requested: string[] = [];
    let converter = "none";
    if (target.mime === "application/pdf") {
      reading = await readPdfPaper(read.bytes);
    } else if (target.mime === DOCX_MIME) {
      const pages = letterheadPagesDocx(read.bytes);
      if (!pages) return fail("not_docx");
      const suite = officeConverter(await firmSimulated(sql, org));
      if (!suite) {
        if (last) return fail("unavailable");
        throw new Error("office_missing");
      }
      converter = suite.name;
      const converted = await suite.docxToPdf(pages);
      if (!converted.ok) {
        if (converted.code === "refused") return fail("refused");
        if (last) return fail("unavailable");
        throw new Error("office_unavailable");
      }
      reading = await readPdfPaper(converted.pdf, { base: docxPageMargins(read.bytes) ?? undefined });
      requested = docxFonts(read.bytes);
    } else {
      return fail("type_not_allowed");
    }
    if (!reading.ok) return fail(reading.code);
    // Every piece and every paper of the client carries the paper: one too heavy is said, never kept.
    if (reading.pdf.byteLength > Number(target.paper_most)) return fail("too_heavy");

    const measure = await measureFile(reading.pdf);
    const [place] = await sql<{ file_id: string; path: string }[]>`
      select * from worker.letterhead_paper_reserve(${org}::uuid, ${source}::uuid, ${reading.pdf.byteLength})`;
    // The firm sent another letterhead, or removed it, while this one was copied.
    if (!place) return;
    const wrote = await store.write(place.path, reading.pdf, "application/pdf", signal);
    if (!wrote.ok) throw new Error(`storage_${wrote.code}`);
    const paper = {
      kind: target.mime === "application/pdf" ? "pdf" : "word",
      pages: reading.pages,
      page: reading.page,
      first: reading.first,
      rest: reading.rest,
      stripped: reading.stripped,
      fonts: reading.fonts.slice(0, 40),
      requested: requested.slice(0, 40),
      missing: missingFonts(requested, reading.fonts).slice(0, 40),
      converter,
    };
    log("letterhead_copied", { org, pages: reading.pages, stripped: reading.stripped, converter });
    return async (tx) => {
      await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
        ${measure.detectedMime}, ${measure.pages})`;
      await tx`select worker.letterhead_converted(${org}::uuid, ${source}::uuid, ${place.file_id}::uuid,
        ${tx.json(paper as never)}::jsonb, null)`;
    };
  },

  // The nightly check of the setups: every firm's steps and lines of what waits, brought up to their facts.
  "core.setup_reconcile":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ firms: number }[]>`select worker.setup_reconcile() as firms`;
      if (row) log("setup_reconciled", { firms: row.firms });
    },

  "custody.code_expire":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.batch_code_expire(${job.key})`;
    },

  // Each batch commits on its own (worker.vault_rewrap), so a stop halfway keeps what was resealed; the job ends when a
  // batch finds nothing left to do, or its lease runs short and the reconciler brings the rest back.
  "custody.rekey": async ({ sql, signal, log }) => {
    const vault = workerVault(sql);
    if (!vault) throw new PermanentError("vault_keys_missing");
    let rewrapped = 0;
    let discarded = 0;
    for (let batch = 0; batch < 50 && !signal.aborted; batch += 1) {
      const report = await vault.rewrap(100);
      rewrapped += report.rewrapped;
      discarded += report.discarded.length;
      if (report.rewrapped + report.discarded.length === 0) break;
    }
    log("vault_rewrapped", { rewrapped, discarded, key_version: vault.currentKeyVersion });
  },

  // The firm's profile (ID-035): what the firm said in the setup, the profile before it and the words asked, and the
  // site's text where the person gave its address and OneJur never read it (it counts as read once tried, whatever
  // it held). A failure that another try could fix tries again while the job has tries; otherwise the writing fails with its code,
  // and the step offers to ask again.
  "core.personality": async (ctx) => {
    const org = ctx.job.key;
    const [row] = await ctx.sql<{ t: PersonalityTarget | null }[]>`select worker.personality_target(${org}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const site = target.site ? await readSiteText(target.site) : null;
    const told = {
      escritorio: target.firm,
      perfil_anterior: target.current?.profile ?? null,
      pedido_de_mudanca: target.change,
      site: site ? { endereco: target.site, texto: site } : null,
    };
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: PERSONALITY_TASK,
      // The model reads what the firm told; the hash also takes the job, so a profile asked again is written again.
      input: { ...told, pedido: ctx.job.id },
      messages: [{ role: "user", content: JSON.stringify(told) }],
      subjectType: "personality",
      subjectId: org,
      requestedBy: target.asked_by,
    });
    // The claim counts this try already: the first is 1, and the kind gives three.
    if (result.kind === "failed" && result.retry && ctx.job.attempts < 3) throw new Error(result.code);
    const written =
      result.kind === "finished" || result.kind === "replayed" ? personalityOutputOf(result.output) : null;
    const runId = "runId" in result ? result.runId : null;
    const code =
      result.kind === "refused" || result.kind === "failed" ? result.code : written ? null : "output_unreadable";
    return async (tx) => {
      const [done] = await tx<{ outcome: string }[]>`
        select worker.personality_done(${org}::uuid, ${runId}::uuid, ${written !== null}, ${code},
          ${written ? tx.json(written.profile as never) : null}::jsonb,
          ${written ? tx.json(written.examples as never) : null}::jsonb,
          ${target.site !== null}) as outcome`;
      ctx.log("personality", { outcome: done?.outcome, code });
    };
  },

  // The script of one of the firm's own areas (ID-036): the area, the firm, its approved profile, the script before it,
  // the words asked and the papers the firm sent for it (a PDF or a photo attached, a Word document as its words); the
  // firm's lawsuits of the area join with the publications (F5). The answer is kept only in the shape the rules give it (scriptOf), which the database checks
  // again with the rules for everybody. A failure another try could fix tries again while the job has tries;
  // otherwise the writing fails with its code, and the step offers to ask again.
  "core.area_script": async (ctx) => {
    const area = ctx.job.key;
    const [row] = await ctx.sql<{ t: AreaScriptTarget | null }[]>`select worker.area_script_target(${area}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const papers = await scriptPapers(target.papers, ctx.signal);
    const told = {
      area: target.area,
      escritorio: target.firm,
      perfil: target.profile,
      processos: [],
      documentos: papers.told,
      roteiro_anterior: target.change ? (target.current?.script ?? null) : null,
      pedido_de_mudanca: target.change,
    };
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: SCRIPT_TASK,
      // The model reads what the firm told; the hash also takes the job, so a script asked again is written again.
      input: { ...told, arquivos: target.papers.map((paper) => paper.sha256), pedido: ctx.job.id },
      messages: [
        {
          role: "user",
          content: JSON.stringify(told),
          ...(papers.attachments.length > 0 ? { attachments: papers.attachments } : {}),
        },
      ],
      subjectType: "area_script",
      subjectId: area,
      requestedBy: target.asked_by,
    });
    if (result.kind === "failed" && result.retry && ctx.job.attempts < 3) throw new Error(result.code);
    const written = result.kind === "finished" || result.kind === "replayed" ? scriptOf(result.output) : null;
    const runId = "runId" in result ? result.runId : null;
    const code =
      result.kind === "refused" || result.kind === "failed" ? result.code : written ? null : "output_unreadable";
    return async (tx) => {
      const [done] = await tx<{ outcome: string }[]>`
        select worker.area_script_done(${area}::uuid, ${runId}::uuid, ${written !== null}, ${code},
          ${written ? tx.json(written as never) : null}::jsonb) as outcome`;
      ctx.log("area_script", { outcome: done?.outcome, code });
    };
  },
};

/** A paper the firm sent for an area's script, where its bytes are. */
interface ScriptPaper {
  file_id: string;
  name: string;
  mime: string;
  bytes: number | string;
  bucket: string;
  path: string;
  state: "reserved" | "stored" | "rejected";
  sha256: string | null;
}

const SCRIPT_PAPER_KIND: Record<string, "image" | "document"> = {
  "application/pdf": "document",
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
};
/** The largest photo the model takes attached. */
const SCRIPT_IMAGE_MOST_BYTES = 5 * 1024 * 1024;

/**
 * The papers as the model reads them: a PDF or a photo attached, a Word document as its words, each named in the
 * briefing; one that cannot be read (rejected, gone, too large, a Word with no words) is left out. A paper still
 * measured waits a few seconds.
 */
async function scriptPapers(papers: ScriptPaper[], signal: AbortSignal) {
  const told: { nome: string; anexado?: true; texto?: string }[] = [];
  const attachments: { kind: "image" | "document"; mime: string; dataBase64: string }[] = [];
  for (const paper of papers) {
    if (paper.state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 3_000));
    if (paper.state !== "stored") continue;
    const word = paper.mime === DOCX_MIME;
    const kind = SCRIPT_PAPER_KIND[paper.mime];
    if (!word && !kind) continue;
    if (kind === "image" && Number(paper.bytes) > SCRIPT_IMAGE_MOST_BYTES) continue;
    const read = await objectReader(paper.bucket).read(paper.path, signal);
    if (!read.ok && read.code === "not_found") continue;
    if (!read.ok) throw storeFailure(read.code);
    if (word) {
      const words = docxText(read.bytes);
      if (words) told.push({ nome: paper.name, texto: words });
      continue;
    }
    told.push({ nome: paper.name, anexado: true });
    attachments.push({ kind: kind!, mime: paper.mime, dataBase64: Buffer.from(read.bytes).toString("base64") });
  }
  return { told, attachments };
}

interface AreaScriptTarget {
  org_id: string;
  area_id: string;
  asked_by: string | null;
  change: string | null;
  area: Record<string, unknown>;
  firm: Record<string, unknown>;
  profile: unknown;
  current: { script: unknown; status: string; version: number } | null;
  papers: ScriptPaper[];
}

interface PersonalityTarget {
  org_id: string;
  asked_by: string | null;
  change: string | null;
  firm: Record<string, unknown>;
  current: { profile: unknown; status: string } | null;
  site: string | null;
}
