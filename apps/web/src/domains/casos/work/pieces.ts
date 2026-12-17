// The piece of a planned lawsuit, by the worker (parity IA-032 to IA-039): written by the AI from the firm's model, the
// library and the case's facts, with nobody's name or identifier in what it reads (@onejur/rules/peca), read by the
// rule and kept as a version, approved by OneJur where the gate passes and the firm lets it; and, once approved, its
// marks filled from the lawsuit and written on the firm's paper with no mark nor code of OneJur: the piece is the
// firm's. Nothing of a person reaches a log: ids and codes only.
import { createHash } from "node:crypto";
import {
  blankPaper,
  writeOnPaper,
  type KeptPaper,
  type PaperBlock,
  type PaperMeasure,
} from "@onejur/documents/letterhead";
import { DOCX_MIME } from "@onejur/documents/detect";
import { measureFile } from "@onejur/documents/measure";
import {
  factsBriefing,
  fillPiece,
  PIECE_FACTS_TASK,
  PIECE_TASK,
  pieceBriefing,
  readPiece,
  restoreNames,
  revisionBriefing,
  type LibrarySource,
  type PieceFacts,
  type PieceLawsuit,
} from "@onejur/rules/peca";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { officeConverter } from "../../../infra/office.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler, type JobContext } from "../../../infra/worker/types.ts";
import { kinds } from "./kinds.ts";

/** A petition a lawyer sent ready (2026-12-17): the file they sent, as the worker finds it. */
interface ReceiveTarget {
  org_id: string;
  case_id: string;
  source_file_id: string | null;
  file_state: "reserved" | "stored" | "rejected" | null;
  bucket: string | null;
  path: string | null;
  mime: string | null;
  max_bytes: number;
}

const RECEIVE_TRIES = kinds.find((kind) => kind.kind === "lawsuits.piece_receive")?.maxAttempts ?? 3;

interface WriteTarget {
  org_id: string;
  case_id: string;
  revise_note: string | null;
  version: number;
  body: string | null;
  facts: PieceFacts;
  model: { ref: string; body: string } | null;
  library: LibrarySource[];
  names: string[];
}

interface IssueTarget {
  org_id: string;
  case_number: number;
  firm: string;
  body: string;
  lawsuit: PieceLawsuit;
  letterhead: { bucket: string; path: string; first: PaperMeasure; rest: PaperMeasure } | null;
}

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** A short line all in capitals is a heading; every other block a paragraph, the long ones indented. */
const HEADING = /^[^a-zà-ÿ]{3,120}$/u;
export function pieceBlocks(text: string): PaperBlock[] {
  const blocks: PaperBlock[] = [];
  for (const chunk of text.replace(/\r\n?/gu, "\n").split(/\n{2,}/u)) {
    const lines = chunk
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    const first = lines[0]!;
    if (lines.length === 1 && HEADING.test(first) && /[A-ZÀ-Ý]/u.test(first)) {
      blocks.push({ kind: blocks.length === 0 ? "title" : "heading", text: first });
    } else {
      blocks.push({ kind: "paragraph", text: lines.join("\n"), indent: lines.length === 1 && first.length > 90 });
    }
  }
  return blocks;
}

async function written(ctx: JobContext, id: string, t: WriteTarget) {
  const finish =
    (
      model: string | null,
      body: string | null,
      notes: string[],
      reading: unknown,
      run: string | null,
      failure: string | null,
    ) =>
    async (tx: TransactionSql) => {
      const [row] = await tx<{ s: string }[]>`
        select worker.piece_written(${id}::uuid, ${model}, ${body}, ${tx.json(notes)}::jsonb,
          ${reading === null ? null : tx.json(reading as never)}::jsonb, ${body === null ? null : sha256(body)},
          ${run}::uuid, ${failure}) as s`;
      ctx.log("piece_written", { piece: id, outcome: row?.s, failure });
    };
  const revising = t.revise_note !== null && t.body !== null;
  if (!revising && !t.model) return finish(null, null, [], null, null, "no_model");
  const content = revising
    ? revisionBriefing({ body: t.body!, note: t.revise_note!, facts: t.facts, library: t.library, names: t.names })
    : pieceBriefing({ template: t.model!.body, facts: t.facts, library: t.library, names: t.names });
  const result = await runForJob(ctx, {
    orgId: t.org_id,
    task: PIECE_TASK,
    input: { peca: id, versao: t.version, pedido: revising ? sha256(t.revise_note!) : "primeira" },
    messages: [{ role: "user", content }],
    subjectType: "piece",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") {
    if (ctx.job.attempts < 3) throw new Error(`piece_${result.code}`);
    const failure = result.code === "provider_not_configured" ? "no_provider" : "gave_up";
    return finish(null, null, [], null, null, failure);
  }
  if (result.approval || result.shadow) return finish(null, null, [], null, null, "gave_up");
  const output = (result.output ?? {}) as { texto?: unknown; observacoes?: unknown };
  const body = typeof output.texto === "string" ? output.texto.trim() : "";
  if (body.length < 50) {
    if (ctx.job.attempts < 3) throw new Error("piece_answer_unusable");
    return finish(null, null, [], null, null, "answer_unusable");
  }
  const notes = Array.isArray(output.observacoes)
    ? output.observacoes.filter((note): note is string => typeof note === "string").slice(0, 30)
    : [];
  const reading = readPiece(body, new Set(t.library.map((source) => source.key)));
  return finish(t.model?.ref ?? null, body, notes, reading, "runId" in result ? result.runId : null, null);
}

interface FactsTarget {
  org_id: string;
  version: number;
  body: string | null;
  names: string[];
}

export const pieceHandlers: Record<string, Handler> = {
  // The facts of the petition for the client (IA-044): the AI reads the petition with the names numbered, and the
  // client reads its facts with the first names given back.
  "lawsuits.piece_facts_write": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: FactsTarget | null }[]>`select worker.piece_facts_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target || !target.body) return;
    const done = (body: string | null, run: string | null, failure: string | null) => async (tx: TransactionSql) => {
      const [saved] = await tx<{ s: string }[]>`
        select worker.piece_facts_written(${id}::uuid, ${target.version}, ${body}, ${run}::uuid, ${failure}) as s`;
      ctx.log("piece_facts_written", { piece: id, outcome: saved?.s, failure });
    };
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: PIECE_FACTS_TASK,
      input: { peca: id, versao: target.version },
      messages: [{ role: "user", content: factsBriefing(target.body, target.names) }],
      subjectType: "piece",
      subjectId: id,
      requestedBy: null,
    });
    if (result.kind !== "finished" && result.kind !== "replayed") {
      if (ctx.job.attempts < 3) throw new Error(`piece_facts_${result.code}`);
      return done(null, null, "gave_up");
    }
    if (result.approval || result.shadow) return done(null, null, "gave_up");
    const facts = (result.output ?? {}) as { fatos?: unknown };
    const text = typeof facts.fatos === "string" ? restoreNames(facts.fatos, target.names).trim() : "";
    return done(text || null, "runId" in result ? result.runId : null, text ? null : "answer_unusable");
  },

  "lawsuits.piece_write": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: WriteTarget | null }[]>`select worker.piece_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    return written(ctx, id, target);
  },

  "lawsuits.piece_issue": async ({ job, sql, signal, log }) => {
    const id = job.key;
    const [row] = await sql<{ t: IssueTarget | null }[]>`select worker.piece_issue_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target || !target.body) return;
    const filled = fillPiece(target.body, target.lawsuit);
    if (!filled.ok) {
      return async (tx) => {
        await tx`select worker.piece_issued(${id}::uuid, null, ${filled.missing}::text[])`;
        log("piece_not_issued", { piece: id, missing: filled.missing });
      };
    }
    let paper: KeptPaper;
    if (target.letterhead) {
      const read = await objectReader(target.letterhead.bucket).read(target.letterhead.path, signal);
      if (!read.ok) throw storeFailure(read.code);
      paper = { pdf: read.bytes, first: target.letterhead.first, rest: target.letterhead.rest };
    } else {
      paper = await blankPaper();
    }
    // The piece is the firm's: no mark nor code of OneJur, the firm's name as who made the file.
    const pdf = await writeOnPaper(paper, pieceBlocks(filled.text), {
      title: `Petição inicial · Caso ${target.case_number}`,
      producer: target.firm,
    });
    const measure = await measureFile(pdf);
    const [place] = await sql<{ file_id: string; path: string }[]>`
      select * from worker.piece_reserve(${id}::uuid, ${pdf.byteLength})`;
    if (!place) return;
    const wrote = await objectReader().write(place.path, pdf, "application/pdf", signal);
    if (!wrote.ok) throw storeFailure(wrote.code);
    log("piece_pdf_written", { piece: id, pages: measure.pages, bytes: measure.bytes });
    return async (tx) => {
      await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
        ${measure.detectedMime}, ${measure.pages})`;
      await tx`select worker.piece_issued(${id}::uuid, ${place.file_id}::uuid, null)`;
    };
  },

  // The petition a lawyer sent ready (the user, 2026-12-17) made the petition's PDF: a PDF kept byte for byte (a
  // signature in it stays whole), a Word document made a PDF by the office suite; either measured and stored as the
  // piece's file, which the filing package takes as it takes OneJur's own. A file still being measured defers the job;
  // one that does not serve fails the piece with why, for the lawyer to send another.
  "lawsuits.piece_receive": async ({ job, sql, signal, log }) => {
    const id = job.key;
    const [row] = await sql<{ t: ReceiveTarget | null }[]>`select worker.piece_receive_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const fail = (failure: "sent_unreadable" | "sent_too_large" | "sent_unconverted") => {
      log("piece_not_received", { piece: id, failure });
      return async (tx: TransactionSql) => {
        await tx`select worker.piece_received(${id}::uuid, ${target.source_file_id}::uuid, null, ${failure})`;
      };
    };
    if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 5_000));
    if (target.file_state !== "stored" || !target.bucket || !target.path) return fail("sent_unreadable");
    const read = await objectReader(target.bucket).read(target.path, signal);
    if (!read.ok) {
      if (read.code === "not_found") return fail("sent_unreadable");
      throw storeFailure(read.code);
    }
    let pdf: Uint8Array;
    if (target.mime === "application/pdf") {
      pdf = read.bytes;
    } else if (target.mime === DOCX_MIME) {
      const last = job.attempts >= RECEIVE_TRIES;
      const suite = officeConverter(await firmSimulated(sql, target.org_id));
      if (!suite) {
        if (last) return fail("sent_unconverted");
        throw new Error("office_missing");
      }
      const converted = await suite.docxToPdf(read.bytes);
      if (!converted.ok) {
        if (converted.code === "refused" || last) return fail("sent_unconverted");
        throw new Error("office_unavailable");
      }
      pdf = converted.pdf;
    } else {
      return fail("sent_unreadable");
    }
    const measure = await measureFile(pdf);
    if (measure.detectedMime !== "application/pdf" || !measure.pages) return fail("sent_unreadable");
    if (pdf.byteLength > Number(target.max_bytes)) return fail("sent_too_large");
    const [place] = await sql<{ file_id: string; path: string }[]>`
      select * from worker.piece_reserve(${id}::uuid, ${pdf.byteLength})`;
    // The lawyer sent another file, or the piece moved on, while this one was made.
    if (!place) return;
    const wrote = await objectReader().write(place.path, pdf, "application/pdf", signal);
    if (!wrote.ok) throw storeFailure(wrote.code);
    log("piece_received_pdf", {
      piece: id,
      pages: measure.pages,
      bytes: measure.bytes,
      word: target.mime !== "application/pdf",
    });
    return async (tx) => {
      await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
        ${measure.detectedMime}, ${measure.pages})`;
      await tx`select worker.piece_received(${id}::uuid, ${target.source_file_id}::uuid, ${place.file_id}::uuid, null)`;
    };
  },
};
