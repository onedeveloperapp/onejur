// The cases' work (docs/PLANO.md 4.5). The state of a case is computed here, in the worker, and nowhere else: a
// person's command only enqueues it, so a session never calls the worker's functions (E4).
import type { ScriptDocumentKind } from "@onejur/rules/area-script";
import { caseFactsOf, caseState } from "@onejur/rules/caso";
import { CHECK_TASK, checkBriefing, checkOutcomeOf, type CheckOutcome } from "@onejur/rules/conferencia";
import { newVerifyCode, verifyUrlFor } from "@onejur/documents/codes";
import { blankPaper, writeOnPaper, type KeptPaper, type PaperMeasure } from "@onejur/documents/letterhead";
import { measureFile } from "@onejur/documents/measure";
import { STAMP_BAND, stampVerification } from "@onejur/documents/stamp";
import { paperFromModel, powerOfAttorney, type Attorney, type Grantor } from "@onejur/rules/papeis";
import { assignSigners, planCase, type CaseClaimant, type Comarca, type StateCourt } from "@onejur/rules/processo";
import { CONTACT_RULE, contactOfAnswer } from "@onejur/rules/protocolo";
import { type Envelope, SignatureAuthError, SignatureUnavailableError } from "@onejur/signatures/types";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler, PermanentError } from "../../../infra/worker/types.ts";
import { providerFor } from "../../../infra/signatures.ts";
import { accountDecided, orderAccount, transcribeAccount } from "./accounts.ts";
import { pieceHandlers } from "./pieces.ts";
import { signatureTarget } from "./signatures.ts";

export const handlers: Record<string, Handler> = {
  ...pieceHandlers,
  "cases.advance":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ n: number }[]>`select worker.case_advance(${job.key}::uuid) as n`;
      if (row && row.n > 0) log("case_advanced", { case: job.key, papers: row.n });
    },

  // The paper filled by the rule from the record (never the AI's), written on the firm's paper with room at each
  // page's foot for the stamp, stamped with the code and the address to check it, its place reserved before its bytes
  // are written, and its measure and its version recorded in the job's last transaction. Nothing of the person reaches
  // a log: ids and codes only.
  "docs.papers_issue": async ({ job, sql, signal, log }) => {
    const id = job.key;
    const [row] = await sql<{ t: PaperTarget | null }[]>`select worker.paper_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const notIssued = (missing: string[], problem: string | null) => async (tx: TransactionSql) => {
      await tx`select worker.paper_not_issued(${id}::uuid, ${missing}::text[], ${problem})`;
      log("paper_not_issued", { paper: id, missing, problem });
    };
    // The firm's own default model of the paper when it has one, else the platform's general text (IA-053). A fee
    // contract is only ever the firm's own: with its model gone, the paper fails saying so.
    const facts = { grantor: target.grantor, attorneys: target.attorneys, firm: target.firm, day: todayInBrasilia() };
    const model = target.firm_model;
    const contract = target.kind === "fee_contract";
    if (contract && !model) return notIssued([], "model_missing");
    const heading = contract ? "Contrato de honorários" : "Procuração";
    const filled = model ? paperFromModel(heading, model.body, facts) : powerOfAttorney(facts);
    const used = model ? `escritorio-${model.id}` : target.model;
    if (!filled.ok) return notIssued(filled.missing, null);
    const origin = process.env.APP_ORIGIN?.trim().replace(/\/+$/u, "");
    // A document whose code points nowhere is not issued: it waits, failed with the code, for the app's address.
    if (!origin) return notIssued([], "origin_missing");

    const store = objectReader(target.letterhead?.bucket);
    let paper: KeptPaper;
    if (target.letterhead) {
      const read = await store.read(target.letterhead.path, signal);
      if (!read.ok) throw storeFailure(read.code);
      paper = { pdf: read.bytes, first: target.letterhead.first, rest: target.letterhead.rest };
    } else {
      paper = await blankPaper();
    }
    const code = newVerifyCode();
    const title = `${filled.title} · Caso ${target.case_number}`;
    const text = await writeOnPaper(paper, filled.blocks, { title, producer: "OneJur" }, { foot: STAMP_BAND });
    const pdf = await stampVerification(
      text,
      { firm: target.firm.name, code, url: verifyUrlFor(origin, code) },
      {
        at: { first: paper.first.margins.bottom, rest: paper.rest.margins.bottom },
        left: { first: paper.first.margins.left, rest: paper.rest.margins.left },
      },
    );
    const measure = await measureFile(pdf);
    const [place] = await sql<{ file_id: string; path: string }[]>`
      select * from worker.paper_reserve(${id}::uuid, ${pdf.byteLength})`;
    // Cancelled, or issued by another try, while this one wrote.
    if (!place) return;
    const wrote = await objectReader().write(place.path, pdf, "application/pdf", signal);
    if (!wrote.ok) throw storeFailure(wrote.code);
    log("paper_written", { paper: id, pages: measure.pages, bytes: measure.bytes });
    return async (tx) => {
      await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
        ${measure.detectedMime}, ${measure.pages})`;
      await tx`select worker.paper_model_used(${id}::uuid, ${used})`;
      await tx`select worker.paper_issued(${id}::uuid, ${place.file_id}::uuid, ${code}, ${title})`;
    };
  },

  // The lawsuit a case becomes (TB-016): the rule plans it from the record (never the AI); the database keeps it once.
  "lawsuits.plan": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: PlanTarget | null }[]>`select worker.lawsuit_plan_target(${job.key}::uuid) as t`;
    const target = row?.t;
    if (!target || target.has_lawsuit || target.claimants.length === 0 || !target.minimum_wage_cents) return;
    const plan = planCase({
      claimants: target.claimants,
      day: todayInBrasilia(),
      minimumWageCents: target.minimum_wage_cents,
      ceilingInMinimumWages: Number(target.ceiling),
      courts: target.courts,
      comarcas: target.comarcas,
    });
    const signed = assignSigners(plan, target.courts, target.signers);
    return async (tx) => {
      const [saved] = await tx<{ n: number }[]>`
        select worker.lawsuit_plan_save(${job.key}::uuid, ${tx.json(signed as never)}::jsonb) as n`;
      log("lawsuit_planned", { case: job.key, lawsuits: saved?.n ?? 0, rule: plan.rule });
    };
  },

  // What a client answered about the contact a court's screen asks (parity TB-081), read by the rule (contato-v1) into
  // the person's record where it had nothing. Nothing of the answer reaches a log: whether each was found, only.
  "cases.contact_read": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: { answer: string } | null }[]>`
      select worker.contact_read_target(${job.key}::uuid) as t`;
    if (!row?.t) return;
    const found = contactOfAnswer(row.t.answer);
    return async (tx) => {
      const [saved] = await tx<{ s: string }[]>`
        select worker.contact_read_save(${job.key}::uuid, ${found.email}, ${found.phone}, ${CONTACT_RULE}) as s`;
      log("contact_read", {
        answer: job.key,
        outcome: saved?.s,
        email: found.email !== null,
        phone: found.phone !== null,
      });
    };
  },

  "cases.state": async ({ job, sql, log }) => {
    const [row] = await sql<{ f: { org_id: string; rev: string | number; facts: unknown } | null }[]>`
      select worker.case_facts(${job.key}::uuid) as f`;
    const read = row?.f;
    if (!read) return;
    const facts = caseFactsOf(read.facts);
    if (!facts) {
      log("case_facts_unreadable", { case: job.key });
      return;
    }
    const state = caseState(facts, new Date().toISOString());
    return async (tx) => {
      await tx`select worker.case_state_save(${job.key}::uuid, ${tx.json(state as never)}::jsonb, ${String(read.rev)}::bigint)`;
    };
  },

  // The file goes to the model attached, with what the case asks it for, whose it is and the case's area; the input
  // hashed is the kind, the name asked and the file's hash, so the same file checked again is the same run. The rule
  // reads the answer; the firm's setting says whether the suggestion acts alone (an approval waits otherwise), and
  // the rule's own holds (another's name, a bill with no day) always wait for a person. A file the measure refused,
  // or one the model cannot read, is refused with words the client understands, with no call.
  "docs.check_document": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: CheckTarget | null }[]>`select worker.case_document_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const finish =
      (
        outcome: "decided" | "held" | "failed",
        runId: string | null,
        approval: string | null,
        code: string | null,
        answer: CheckAnswer | null,
      ) =>
      async (tx: TransactionSql) => {
        await tx`select worker.case_document_checked(${id}::uuid, ${outcome}, ${runId}::uuid, ${approval}::uuid,
          ${code}, ${answer === null ? null : tx.json(answer as never)}::jsonb)`;
        ctx.log("case_document_checked", { outcome, kind: target.kind, code, hold: answer?.hold ?? null });
      };
    const refuse = (reason: string) => finish("decided", null, null, null, { suggestion: "refuse", reason, read: {} });
    if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 3_000));
    if (target.file_state === "rejected") return refuse(REJECTED[target.file_rejected ?? ""] ?? UNREADABLE);
    // A file the purpose took and the model does not read (a HEIC photo, a photo over what it takes) is the client's
    // good file: it waits for a person, never refused for the model's limit (parity CA-039, CA-A06).
    const attachment = ATTACHMENT_KIND[target.mime];
    if (!attachment) return finish("failed", null, null, "format_unread", null);
    if (attachment === "image" && Number(target.bytes) > IMAGE_MOST_BYTES) {
      return finish("failed", null, null, "image_too_large", null);
    }
    const read = await objectReader(target.bucket).read(target.path, ctx.signal);
    if (!read.ok && read.code === "not_found") return finish("failed", null, null, "file_missing", null);
    if (!read.ok) throw storeFailure(read.code);

    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: CHECK_TASK,
      input: { documento: target.kind, pedido: target.need_name ?? "", arquivo: target.sha256 },
      messages: [
        {
          role: "user",
          content: checkBriefing({
            kind: target.kind,
            needName: target.need_name,
            personName: target.person_name,
            area: target.area,
          }),
          attachments: [
            { kind: attachment, mime: target.mime, dataBase64: Buffer.from(read.bytes).toString("base64") },
          ],
        },
      ],
      subjectType: "case_document",
      subjectId: id,
      requestedBy: null,
    });
    if (result.kind !== "finished" && result.kind !== "replayed") {
      return finish("failed", "runId" in result ? result.runId : null, null, result.code, null);
    }
    const outcome = checkOutcomeOf(result.output, {
      kind: target.kind,
      today: todayInBrasilia(),
      addressMonths: Number(target.address_months) || 3,
    });
    if (!outcome) return finish("failed", result.runId, null, "answer_unreadable", null);
    const held = Boolean(result.approval) || Boolean(result.shadow) || outcome.hold !== null;
    return finish(held ? "held" : "decided", result.runId, result.approval ?? null, null, answerOf(outcome));
  },

  "cases.account_transcribe": transcribeAccount,
  "cases.account_order": orderAccount,
  "cases.account_decided": accountDecided,

  "ops.import_expire":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.import_expire(${job.key}::uuid)`;
    },

  "docs.check_decided":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ s: string }[]>`select worker.case_document_decided(${job.key}::uuid) as s`;
      log("case_document_decided", { outcome: row?.s ?? null });
    },

  // A paper sent to be signed (parity CA-049): marked as attempted in a transaction of its own before the call, so a
  // try that died after the provider took it is never sent twice (it is uncertain); then the PDF of the version and
  // its signers, with the contacts the record holds now, go to the firm's account. No answer leaves it uncertain; a
  // refusal fails it with its code (the account's keys refused also mark the connection); the account's limit of
  // calls waits an hour with the attempt given back.
  "docs.signature_open": async ({ job, sql, signal, log }) => {
    const target = await signatureTarget(sql, job.key);
    if (!target || target.state !== "reserved") return;
    const id = target.id;
    const notOpened = (state: "uncertain" | "failed", problem: string | null) => async (tx: TransactionSql) => {
      await tx`select worker.signature_not_opened(${id}::uuid, ${state}, ${problem})`;
    };
    const access = await providerFor(sql, target, "signature.open");
    if (access.kind === "refused") return notOpened("failed", access.code);
    const read = await objectReader(target.document.bucket).read(target.document.path, signal);
    if (!read.ok && read.code === "not_found") return notOpened("failed", "file_missing");
    if (!read.ok) throw storeFailure(read.code);
    const [first] = await sql<{ ok: boolean }[]>`select worker.signature_attempt(${id}::uuid) as ok`;
    if (!first?.ok) {
      log("signature_uncertain", { envelope: id });
      return;
    }
    let envelope: Envelope;
    try {
      envelope = await access.provider.createEnvelope({
        pdf: read.bytes,
        title: `${target.document.title} · ${target.document.code}`,
        signers: target.signers.map((s) => ({
          name: s.name,
          ...(s.email ? { email: s.email } : {}),
          ...(s.phone ? { phone: s.phone } : {}),
        })),
        externalId: id,
      });
    } catch (error) {
      if (error instanceof SignatureAuthError) {
        await access.report(false, "token_refused");
        return notOpened("failed", "account_refused");
      }
      if (error instanceof SignatureUnavailableError) {
        if (error.code === "provider_rate_limited") {
          // Nothing left: the try may send again once the hour passes.
          await sql`select worker.signature_attempt_back(${id}::uuid)`;
          throw new DeferError("provider_rate_limited", new Date(Date.now() + 3_600_000));
        }
        if (error.status === null || error.status >= 500) return notOpened("uncertain", null);
        return notOpened("failed", error.code ?? `provider_${error.status}`);
      }
      // Whatever else happened, the provider may have the envelope: a person decides.
      log("signature_open_unknown", { envelope: id });
      return notOpened("uncertain", null);
    }
    await access.report(true);
    log("signature_opened", { envelope: id, method: target.method });
    const urls = envelope.signers.map((s) => s.signUrl);
    return async (tx) => {
      await tx`select worker.signature_opened(${id}::uuid, ${envelope.id}, ${urls}::text[])`;
    };
  },

  // An open envelope read again at its provider (parity CA-049, CA-050, CA-054): the webhook is never the truth. Each
  // signer's instant kept; refused or expired ends it; signed, its PDF is measured and stored, and the envelope signed
  // with the case's advance in the same transaction.
  "docs.signature_sync": async ({ job, sql, signal, log }) => {
    const target = await signatureTarget(sql, job.key);
    if (!target || target.state !== "open" || !target.provider_id) return;
    const id = target.id;
    const access = await providerFor(sql, target, "signature.sync");
    if (access.kind === "refused") throw new PermanentError(access.code);
    let envelope: Envelope | null;
    try {
      envelope = await access.provider.getStatus(target.provider_id);
    } catch (error) {
      if (error instanceof SignatureAuthError) {
        await access.report(false, "token_refused");
        throw new PermanentError("account_refused");
      }
      if (error instanceof SignatureUnavailableError && error.code === "provider_rate_limited") {
        throw new DeferError("provider_rate_limited", new Date(Date.now() + 3_600_000));
      }
      throw error;
    }
    if (!envelope) throw new PermanentError("provider_lost");
    const instants = envelope.signers.map((s) => s.signedAt ?? "");
    if (envelope.status !== "signed") {
      log("signature_read", { envelope: id, status: envelope.status });
      const status = envelope.status;
      return async (tx) => {
        await tx`select worker.signature_synced(${id}::uuid, ${status}, ${instants}::text[])`;
      };
    }
    const signed = await access.provider.downloadSigned(target.provider_id, envelope);
    const measure = await measureFile(signed.pdf);
    const [place] = await sql<{ file_id: string; path: string }[]>`
      select * from worker.signature_reserve_signed(${id}::uuid, ${signed.pdf.byteLength})`;
    if (!place) return;
    const wrote = await objectReader().write(place.path, signed.pdf, "application/pdf", signal);
    if (!wrote.ok) throw storeFailure(wrote.code);
    await access.report(true);
    log("signature_signed", { envelope: id, method: target.method, bytes: measure.bytes });
    return async (tx) => {
      await tx`select worker.signature_synced(${id}::uuid, 'signed', ${instants}::text[])`;
      await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
        ${measure.detectedMime}, ${measure.pages})`;
      await tx`select worker.signature_signed(${id}::uuid, ${place.file_id}::uuid)`;
    };
  },

  // A cancelled envelope told to its provider (parity CA-049): whatever it answers (cancelled, already ended, already
  // signed, unknown) it has been told; an account that no longer opens has nothing to tell it with, and that is said
  // as told too, so the net does not ask again.
  "docs.signature_cancel": async ({ job, sql, log }) => {
    const target = await signatureTarget(sql, job.key);
    if (!target || target.state !== "cancelled" || !target.provider_id || target.provider_told_at) return;
    const id = target.id;
    const told = async (tx: TransactionSql) => {
      await tx`select worker.signature_provider_told(${id}::uuid)`;
    };
    const access = await providerFor(sql, target, "signature.cancel");
    if (access.kind === "refused") {
      log("signature_cancel_untold", { envelope: id, code: access.code });
      return told;
    }
    try {
      const answer = await access.provider.cancelDocument(target.provider_id, "Cancelado pelo escritório.");
      log("signature_cancel_told", { envelope: id, answer });
      return told;
    } catch (error) {
      if (error instanceof SignatureAuthError) {
        await access.report(false, "token_refused");
        return told;
      }
      if (error instanceof SignatureUnavailableError && error.code === "provider_rate_limited") {
        throw new DeferError("provider_rate_limited", new Date(Date.now() + 3_600_000));
      }
      throw error;
    }
  },
};

interface CheckTarget {
  org_id: string;
  kind: ScriptDocumentKind;
  need_name: string | null;
  person_name: string | null;
  area: string | null;
  address_months: number | string | null;
  file_state: "reserved" | "stored" | "rejected";
  file_rejected: string | null;
  bucket: string;
  path: string;
  mime: string;
  bytes: number | string;
  sha256: string | null;
}

/** What the database keeps of a check: the suggestion, what the client reads and what the document says. */
type CheckAnswer = {
  suggestion: CheckOutcome["suggestion"];
  reason: string;
  read: CheckOutcome["read"];
  identified?: string;
  note?: string;
  name_on_document?: string;
  name_matches?: CheckOutcome["nameMatches"];
  hold?: CheckOutcome["hold"];
};

const answerOf = (outcome: CheckOutcome): CheckAnswer => ({
  suggestion: outcome.suggestion,
  reason: outcome.reason,
  read: outcome.read,
  identified: outcome.identified,
  note: outcome.note,
  name_on_document: outcome.nameOnDocument,
  name_matches: outcome.nameMatches,
  hold: outcome.hold,
});

/** What the model reads of each type a document of a case takes; a HEIC photo is not one of them. */
const ATTACHMENT_KIND: Record<string, "image" | "document"> = {
  "application/pdf": "document",
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
};

/** The largest image the model takes (Anthropic's 5 MB); the link makes a photo smaller before sending it. */
const IMAGE_MOST_BYTES = 5 * 1024 * 1024;

// What the client reads of a file refused before any check, in plain words (never a code).
const UNREADABLE = "Este arquivo não abre aqui. Envie uma foto ou um PDF do documento.";
const TOO_LARGE = "Este arquivo é grande demais. Envie uma foto ou um PDF menor, de até 30 MB.";
const REJECTED: Record<string, string> = {
  too_large: TOO_LARGE,
  empty: "O arquivo chegou vazio. Envie de novo, por favor.",
  not_uploaded: "O arquivo não chegou inteiro. Envie de novo, por favor.",
  type_not_allowed: UNREADABLE,
};

/** Today in Brasília, as YYYY-MM-DD. */
const todayInBrasilia = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);

/** What OneJur plans a case's lawsuit from (worker.lawsuit_plan_target). */
interface PlanTarget {
  org_id: string;
  has_lawsuit: boolean;
  mode: string | null;
  claimants: CaseClaimant[];
  minimum_wage_cents: number | null;
  ceiling: number | string;
  courts: StateCourt[];
  comarcas: Comarca[];
  signers: { id: string; ufs: string[]; causes: Record<string, number> }[];
}

/** What the worker issues a paper from (worker.paper_target). */
interface PaperTarget {
  org_id: string;
  case_id: string;
  case_number: number;
  kind: string;
  model: string;
  firm: { name: string; society: { uf: string; number: string } | null };
  letterhead: { bucket: string; path: string; first: PaperMeasure; rest: PaperMeasure } | null;
  grantor: Grantor;
  attorneys: Attorney[];
  /** The firm's own default model of the paper, when it has one. */
  firm_model: { id: string; name: string; body: string } | null;
}
