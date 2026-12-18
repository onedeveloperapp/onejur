// The commands of the cases (docs/PLANO.md F3). Each is one transaction through action(); the database checks the
// firm, the second factor and the visit again, and writes the audit, the timeline and the job in the same transaction.
import { createHash } from "node:crypto";
import { readPiece } from "@onejur/rules/peca";
import { decideForum } from "@onejur/rules/processo";
import { READ_PERSON_FIELDS } from "@onejur/rules/reading";
import type { TransactionSql } from "postgres";
import { z } from "zod";
import { action, refusalCode } from "../../infra/action.ts";
import { asServer, DatabaseRefusal, write, type Claims } from "../../infra/db.ts";
import { standIn } from "../../infra/stand-in.ts";
import { objectStore } from "../../infra/storage.ts";
import {
  DEADLINE_IMPORT_RULE,
  deadlineLinesInput,
  decideDeadlineLines,
  numbersOf,
  type DeadlineContext,
  type DeadlineCounts,
} from "./views/deadline-import.ts";

const text = (max: number) => z.string().trim().max(max).optional().default("");
const mark = z.object({ document: z.uuid(), kind: z.string().max(40) });

/**
 * A person of the firm opens a case by hand, the exception (parity CA-001): of an area the firm has, for a person given
 * by their documents (each field read marked) or typed. A CPF the firm already has opens it for that person, and what
 * came only fills what they lack.
 */
export const openCase = action(
  z.object({
    area: z.uuid(),
    person: z.object({
      full_name: z.string().trim().min(3).max(160),
      cpf: text(20),
      birth_date: text(10),
      nationality: text(60),
      email: text(160),
      phone: text(20),
      postal_code: text(9),
      street: text(160),
      address_number: text(20),
      complement: text(120),
      district: text(120),
      city: text(120),
      uf: text(2),
    }),
    read: z.partialRecord(z.enum(READ_PERSON_FIELDS), mark).optional(),
    note: text(2000),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ opened: { case: string; number: number } }[]>`
      select api.open_case(${input.area}::uuid, ${tx.json(input.person as never)}::jsonb,
        ${tx.json((input.read ?? {}) as never)}::jsonb, ${input.note}) as opened`;
    if (!row) throw new Error("case_not_opened");
    return { id: row.opened.case, number: row.opened.number };
  },
);

/**
 * A case opened from a person's page (parity CA-096; the product rule that a record the firm already holds is chosen,
 * never typed again): for that person, asking only the area and a note.
 */
export const openCaseFor = action(
  z.object({ area: z.uuid(), person: z.uuid(), note: text(2000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ opened: { case: string; number: number } }[]>`
      select api.open_case(${input.area}::uuid, ${tx.json({ id: input.person } as never)}::jsonb, '{}'::jsonb,
        ${input.note}) as opened`;
    if (!row) throw new Error("case_not_opened");
    return { id: row.opened.case, number: row.opened.number };
  },
);

const personFields = z.object({
  full_name: z.string().trim().min(3).max(160),
  cpf: text(20),
  birth_date: text(10),
  nationality: text(60),
  email: text(160),
  phone: text(20),
  postal_code: text(9),
  street: text(160),
  address_number: text(20),
  complement: text(120),
  district: text(120),
  city: text(120),
  uf: text(2),
});

/**
 * A person registered with no case (parity CA-095): given by their documents (each field read marked) or typed. A CPF
 * the firm already has answers as that person, and what came only fills what they lack; anyone else is a contact.
 */
export const savePerson = action(
  z.object({ person: personFields, read: z.partialRecord(z.enum(READ_PERSON_FIELDS), mark).optional() }),
  async (input, { tx }) => {
    const [row] = await tx<{ saved: { person: string; known: boolean } }[]>`
      select api.save_person(${tx.json(input.person as never)}::jsonb, ${tx.json((input.read ?? {}) as never)}::jsonb)
        as saved`;
    if (!row) throw new Error("person_not_saved");
    return { id: row.saved.person, known: row.saved.known };
  },
);

/** A person's word about the firm's marketing (parity CA-099): none, with how they said it, or wanted again. */
export const setPersonMarketing = action(
  z.object({ person: z.uuid(), off: z.boolean(), how: z.enum(["phone", "message", "in_person"]).nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.set_person_marketing(${input.person}::uuid, ${input.off}, ${input.how}) as outcome`;
    return { outcome: row?.outcome ?? "unchanged" };
  },
);

const ofCase = z.object({ case: z.uuid() });

/**
 * A person of the firm makes the client's link of a case (parity CA-063): the token comes back this once, to copy or to
 * open on the firm's WhatsApp, and the claimant's live link ends as renewed.
 */
export const makeClientLink = action(ofCase, async (input, { tx }) => {
  const [row] = await tx<{ made: { link: string; token: string; expires_at: string } }[]>`
    select api.client_link_make(${input.case}::uuid) as made`;
  if (!row) throw new Error("link_not_made");
  return { link: row.made.link, token: row.made.token, expiresAt: row.made.expires_at };
});

/** The person sent the case's live link to the client, by copying it or on WhatsApp (parity CA-064). */
export const markLinkSent = action(
  z.object({ case: z.uuid(), how: z.enum(["copied", "whatsapp"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ sent: boolean }[]>`select api.client_link_sent(${input.case}::uuid, ${input.how}) as sent`;
    return { first: row?.sent === true };
  },
);

/** A person of the firm ends the client's link of a case at once (parity CA-063). */
export const endClientLink = action(ofCase, async (input, { tx }) => {
  const [row] = await tx<{ ended: number }[]>`select api.client_link_end_now(${input.case}::uuid) as ended`;
  return { ended: row?.ended ?? 0 };
});

/**
 * A person of the firm accepts or refuses a document of a case (parity CA-040): one OneJur left for them, one it
 * decided, or one whose check failed. Refusing asks for the reason the client reads.
 */
export const decideDocument = action(
  z.object({ document: z.uuid(), accept: z.boolean(), reason: z.string().trim().max(400).optional().default("") }),
  async (input, { tx }) => {
    const [row] = await tx<{ state: "accepted" | "refused" }[]>`
      select api.case_document_decide(${input.document}::uuid, ${input.accept}, ${input.reason}) as state`;
    return { state: row?.state ?? (input.accept ? "accepted" : "refused") };
  },
);

/** A person asks a paper issued again: one that waited for a fact (after giving it) or whose issue failed. */
export const retryPaper = action(z.object({ paper: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ state: "issuing" }[]>`select api.paper_retry(${input.paper}::uuid) as state`;
  return { state: row?.state ?? "issuing" };
});

/** A person cancels a paper of the case, with the reason: it stays cancelled (parity CA-047). */
export const cancelPaper = action(
  z.object({ paper: z.uuid(), reason: z.string().trim().max(400) }),
  async (input, { tx }) => {
    const [row] = await tx<
      { state: "cancelled" }[]
    >`select api.paper_cancel(${input.paper}::uuid, ${input.reason}) as state`;
    return { state: row?.state ?? "cancelled" };
  },
);

/** A person sends an issued paper to be signed at the firm's account (parity CA-049). */
export const sendForSignature = action(z.object({ paper: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.signature_send(${input.paper}::uuid) as id`;
  return { envelope: row?.id ?? null };
});

/** A person cancels a request to sign, with the reason; the provider is told (parity CA-049). */
export const cancelSignature = action(
  z.object({ envelope: z.uuid(), reason: z.string().trim().max(400) }),
  async (input, { tx }) => {
    const [row] = await tx<
      { state: "cancelled" }[]
    >`select api.signature_cancel(${input.envelope}::uuid, ${input.reason}) as state`;
    return { state: row?.state ?? "cancelled" };
  },
);

/** A person asks OneJur to read an open request to sign again at its provider now (parity CA-050). */
export const refreshSignature = action(z.object({ envelope: z.uuid() }), async (input, { tx }) => {
  await tx`select api.signature_refresh(${input.envelope}::uuid)`;
  return { asked: true };
});

/**
 * A signer answers on the signature platform's stand-in (SIGNATURES_SIMULATOR, parity CA-072): signs or refuses, and
 * the stand-in calls back as a vendor's webhook would. Never in production: the page that calls it is not served
 * there, and this refuses too.
 */
export async function answerSimulator(
  id: string,
  position: number,
  answer: "sign" | "refuse",
): Promise<{ ok: true; status: string } | { ok: false; code: string }> {
  if (!standIn("SIGNATURES_SIMULATOR")) return { ok: false, code: "simulator_off" };
  if (!/^sim_[A-Za-z0-9_-]{16,40}$/u.test(id) || !Number.isInteger(position) || position < 1) {
    return { ok: false, code: "simulated_not_found" };
  }
  try {
    const status = await asServer(async (tx) => {
      const [row] = await tx<{ s: string }[]>`select api.simulator_answer(${id}, ${position}, ${answer}) as s`;
      return row?.s ?? "pending";
    });
    return { ok: true, status };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

/** What a signature platform's webhook names, once read: the envelope and, for D4Sign, the platform's own document. */
export interface SignatureHookTarget {
  /** The SHA-256 of the connection's webhook secret, never the secret. */
  secret_sha256: string;
  provider_id: string | null;
}

const ENVELOPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/**
 * A delivery of ZapSign's or D4Sign's webhook (parity CA-050), in one transaction of the app's server role: the
 * envelope it names, open at that platform, gives the hash of its connection's secret; `accept` checks the delivery
 * against it (in constant time, in the route); only then is the envelope read again from the platform. Answers asked,
 * refused (the secret did not match) or unknown (no open envelope of that platform by that id).
 */
export async function receiveSignatureHook(
  method: "zapsign" | "d4sign",
  envelope: string,
  accept: (target: SignatureHookTarget) => boolean,
): Promise<"asked" | "refused" | "unknown"> {
  if (!ENVELOPE.test(envelope)) return "unknown";
  return asServer(async (tx) => {
    const [row] = await tx<{ t: SignatureHookTarget | null }[]>`
      select api.signature_hook_target(${method}, ${envelope}::uuid) as t`;
    if (!row?.t) return "unknown";
    if (!accept(row.t)) return "refused";
    const [asked] = await tx<{ ok: boolean }[]>`select api.signature_hook(${method}, ${envelope}::uuid) as ok`;
    return asked?.ok ? "asked" : "unknown";
  });
}

// ---------- The client's commands by the link's token (parity CA-071) ----------
// The app's server role runs them, never a session; the token is resolved once by the database, which answers the
// same refusal (link_closed) for any token that opens nothing now.

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/u;
type Answer<T> = { ok: true; data: T } | { ok: false; code: string };

async function byToken<T>(token: string, work: (tx: TransactionSql) => Promise<T>): Promise<Answer<T>> {
  if (!TOKEN.test(token)) return { ok: false, code: "link_closed" };
  try {
    return { ok: true, data: await asServer(work) };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

const reserveInput = z.object({
  need: z.uuid(),
  name: z.string().trim().min(1).max(200),
  mime: z.string().max(120),
  bytes: z.number().int().positive(),
});

export interface LinkUpload {
  fileId: string;
  /** Where the browser PUTs the bytes, with no key. */
  uploadUrl: string;
}

/**
 * The client reserves the upload of a document the case asks of them and gets the address to send it to. The address
 * is signed after the reservation committed: when Storage does not answer, the reservation expires by itself.
 */
export async function startLinkUpload(token: string, input: unknown): Promise<Answer<LinkUpload>> {
  const parsed = reserveInput.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const reserved = await byToken(token, async (tx) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.link_upload_reserve(${token}, ${parsed.data.need}::uuid, ${parsed.data.name},
        ${parsed.data.mime}, ${parsed.data.bytes})`;
    if (!row) throw new Error("reserve_empty");
    return row;
  });
  if (!reserved.ok) return reserved;
  const signed = await objectStore(reserved.data.bucket).signUpload(reserved.data.path);
  if (!signed.ok) return { ok: false, code: signed.code === "unavailable" ? "storage_unavailable" : "storage_refused" };
  return { ok: true, data: { fileId: reserved.data.file_id, uploadUrl: signed.url } };
}

/** The bytes reached the address: OneJur measures and checks the document now. */
export async function finishLinkUpload(token: string, fileId: unknown): Promise<Answer<{ state: string }>> {
  const parsed = z.uuid().safeParse(fileId);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ state: string }[]>`select api.link_upload_finish(${token}, ${parsed.data}::uuid) as state`;
    return { state: row?.state ?? "checking" };
  });
}

/** The client does not have a document the case asks that is not essential: the case goes on without it. */
export async function sayNotHave(token: string, need: unknown): Promise<Answer<{ state: string }>> {
  const parsed = z.uuid().safeParse(need);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ state: string }[]>`select api.link_not_have(${token}, ${parsed.data}::uuid) as state`;
    return { state: row?.state ?? "not_have" };
  });
}

/** A line of a portfolio as the screen read it: what api.import_commit checks again when it writes its case. */
const importLine = z.object({
  line: z.number().int().min(1).max(2_000_000),
  cnj: z.string().max(40),
  client_name: z.string().max(160),
  /** A line the screen read as one that does not go, with why: kept as refused, never written. */
  refused: z
    .enum(["missing_cnj", "imprecise_cnj", "invalid_cnj", "court_not_known", "missing_client", "duplicate"])
    .optional(),
  cpf: z
    .string()
    .regex(/^[0-9]{11}$/)
    .nullable()
    .optional(),
  kind: z.enum(["juizado", "comum"]).optional(),
  court: z.string().max(10).optional(),
  unit: z.string().max(200).nullable().optional(),
  comarca: z.string().max(120).nullable().optional(),
  filed_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  closed: z.boolean().optional(),
  summary: z.string().max(1000).nullable().optional(),
  area_id: z.uuid().nullable().optional(),
  class_name: z.string().max(80).nullable().optional(),
});

/** A person of the firm begins the import of a portfolio (parity CA-086): how many lines will come, and from where. */
export const startImport = action(
  z.object({ source: text(60), file: text(200), total: z.number().int().min(0).max(1_000_000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.import_start(${input.source}, ${input.file}, ${input.total}) as id`;
    if (!row) throw new Error("import_not_started");
    return { batch: row.id };
  },
);

/** A few lines of a batch (parity CA-086). */
export const addImportLines = action(
  z.object({ batch: z.uuid(), lines: z.array(importLine).max(1000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ have: number }[]>`
      select api.import_add(${input.batch}::uuid, ${tx.json(input.lines as never)}::jsonb) as have`;
    return { have: Number(row?.have ?? 0) };
  },
);

export interface ImportProgress {
  done: boolean;
  counts: Record<"lines" | "pending" | "created" | "exists" | "refused" | "kept" | "reverted", number>;
}

/** The cases of a batch opened, a few lines a call (parity CA-086 to CA-088). */
export const commitImport = action(z.object({ batch: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ progress: ImportProgress }[]>`select api.import_commit(${input.batch}::uuid) as progress`;
  if (!row) throw new Error("import_not_committed");
  return row.progress;
});

/** An import undone, a few lines a call: only the cases nobody touched go (parity CA-091). */
export const revertImport = action(z.object({ batch: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ progress: ImportProgress }[]>`select api.import_revert(${input.batch}::uuid) as progress`;
  if (!row) throw new Error("import_not_reverted");
  return row.progress;
});

/** A batch none of whose cases was opened, given up. */
export const discardImport = action(z.object({ batch: z.uuid() }), async (input, { tx }) => {
  await tx`select api.import_discard(${input.batch}::uuid)`;
  return null;
});

/**
 * The previous system's open deadlines brought (parity TB-044): in one transaction, what the firm has is read, the
 * import's rule decides each line over it (views/deadline-import.ts) and the database writes what it decided, with the
 * rule's version, checking its shape and its firm. Returns the batch and how many lines came to each outcome.
 */
export const bringDeadlines = action(
  z.object({ source: text(60), file: text(200), lines: deadlineLinesInput }),
  async (input, { tx }) => {
    const [read] = await tx<{ c: DeadlineContext | null }[]>`
      select api.deadline_import_context(${numbersOf(input.lines)}::text[]) as c`;
    if (!read?.c) throw new Error("deadline_context_missing");
    const decided = decideDeadlineLines(input.lines, read.c);
    const [row] = await tx<{ brought: { batch: string; counts: { lines: number } & DeadlineCounts } }[]>`
      select api.deadline_import_bring(${input.source}, ${input.file}, ${DEADLINE_IMPORT_RULE},
        ${tx.json(decided as never)}::jsonb) as brought`;
    if (!row) throw new Error("deadlines_not_brought");
    return row.brought;
  },
);

/** A deadline brought from the previous system confirmed on that system's day, with one click (parity TB-044). */
export const keepPreviousDay = action(z.object({ deadline: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ day: string }[]>`select api.deadline_keep_previous(${input.deadline}::uuid)::text as day`;
  return { day: row?.day ?? null };
});

const audioInput = z.object({
  name: z.string().trim().min(1).max(200),
  mime: z.string().max(120),
  bytes: z.number().int().positive(),
});

/** The client writes what happened on the link (parity CA-073): ready at once, and OneJur orders its facts. */
export async function writeLinkAccount(token: string, text: unknown): Promise<Answer<{ id: string }>> {
  const parsed = z.string().trim().min(1).max(30000).safeParse(text);
  if (!parsed.success) return { ok: false, code: "account_text_invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ id: string }[]>`select api.link_account_write(${token}, ${parsed.data}) as id`;
    if (!row) throw new Error("account_not_written");
    return { id: row.id };
  });
}

/** The client sends an audio of what happened on the link: reserved, then sent straight to storage. */
export async function startLinkAccountAudio(token: string, input: unknown): Promise<Answer<LinkUpload>> {
  const parsed = audioInput.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const reserved = await byToken(token, async (tx) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.link_account_reserve(${token}, ${parsed.data.name}, ${parsed.data.mime},
        ${parsed.data.bytes})`;
    if (!row) throw new Error("reserve_empty");
    return row;
  });
  if (!reserved.ok) return reserved;
  const signed = await objectStore(reserved.data.bucket).signUpload(reserved.data.path);
  if (!signed.ok) return { ok: false, code: signed.code === "unavailable" ? "storage_unavailable" : "storage_refused" };
  return { ok: true, data: { fileId: reserved.data.file_id, uploadUrl: signed.url } };
}

/** The audio's bytes reached their address: OneJur measures and transcribes it. */
export async function finishLinkAccountAudio(token: string, fileId: unknown): Promise<Answer<{ state: string }>> {
  const parsed = z.uuid().safeParse(fileId);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<
      { state: string }[]
    >`select api.link_account_finish(${token}, ${parsed.data}::uuid) as state`;
    return { state: row?.state ?? "transcribing" };
  });
}

/** The client confirms the order of the facts, or says what is wrong in it (parity CA-031). */
export async function answerLinkOrder(token: string, input: unknown): Promise<Answer<{ answer: string }>> {
  const parsed = z
    .object({ answer: z.enum(["confirmed", "contested"]), note: z.string().trim().max(2000).optional().default("") })
    .safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ answer: string }[]>`
      select api.link_order_answer(${token}, ${parsed.data.answer}, ${parsed.data.note || null}) as answer`;
    return { answer: row?.answer ?? parsed.data.answer };
  });
}

/** A person of the firm writes what the client told them (parity CA-030, CA-032). */
export const writeAccount = action(
  z.object({ case: z.uuid(), text: z.string().trim().max(30000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select api.account_write(${input.case}::uuid, ${input.text}) as id`;
    if (!row) throw new Error("account_not_written");
    return { id: row.id };
  },
);

/** A person of the firm sends an audio of the client's account: reserved, then sent straight to storage. */
export const startAccountAudio = action(
  z.object({
    case: z.uuid(),
    name: z.string().trim().min(1).max(200),
    mime: z.string().max(120),
    bytes: z.number().int().positive(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.account_audio_reserve(${input.case}::uuid, ${input.name}, ${input.mime},
        ${input.bytes})`;
    if (!row) throw new Error("reserve_empty");
    const signed = await objectStore(row.bucket).signUpload(row.path);
    if (!signed.ok) throw new Error(signed.code === "unavailable" ? "storage_unavailable" : "storage_refused");
    return { fileId: row.file_id, uploadUrl: signed.url };
  },
);

/**
 * A person of the firm sends a document the case asks of its client, one they already have in hand (the user,
 * 2026-12-17): reserved for the need, then sent straight to storage.
 */
export const startCaseUpload = action(
  z.object({
    need: z.uuid(),
    name: z.string().trim().min(1).max(200),
    mime: z.string().max(120),
    bytes: z.number().int().positive(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.case_upload_reserve(${input.need}::uuid, ${input.name}, ${input.mime},
        ${input.bytes})`;
    if (!row) throw new Error("reserve_empty");
    const signed = await objectStore(row.bucket).signUpload(row.path);
    if (!signed.ok) throw new Error(signed.code === "unavailable" ? "storage_unavailable" : "storage_refused");
    return { fileId: row.file_id, uploadUrl: signed.url };
  },
);

/** The bytes of the firm's document reached their address: OneJur measures and checks it as the client's own. */
export const finishCaseUpload = action(z.object({ file: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ state: string }[]>`select api.case_upload_finish(${input.file}::uuid) as state`;
  return { state: row?.state ?? "checking" };
});

/** The bytes of the firm's audio reached their address: OneJur measures and transcribes it. */
export const finishAccountAudio = action(z.object({ file: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ state: string }[]>`select api.account_audio_finish(${input.file}::uuid) as state`;
  return { state: row?.state ?? "transcribing" };
});

/** A person of the firm decides the order of the facts that waits for them (parity CA-031). */
export const decideOrder = action(
  z.object({
    case: z.uuid(),
    verdict: z.enum(["approved", "returned", "rejected"]),
    note: z.string().trim().max(2000).optional().default(""),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ verdict: string }[]>`
      select api.order_decide(${input.case}::uuid, ${input.verdict}, ${input.note || null}) as verdict`;
    return { verdict: row?.verdict ?? input.verdict };
  },
);

/** The client answers on the link a question about what the account lacks (parity CA-032). */
export async function answerLinkQuestion(token: string, input: unknown): Promise<Answer<{ complete: boolean }>> {
  const parsed = z.object({ question: z.uuid(), text: z.string().trim().min(1).max(4000) }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "answer_invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ done: boolean }[]>`
      select api.link_answer(${token}, ${parsed.data.question}::uuid, ${parsed.data.text}) as done`;
    return { complete: row?.done === true };
  });
}

/** The client stops the process notices on their link, or takes them back (parity AT-058; the owner, 2026-11-03). */
export async function stopLinkNotices(token: string, input: unknown): Promise<Answer<{ stopped: boolean }>> {
  const parsed = z.object({ stop: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ stopped: boolean }[]>`select api.link_notices(${token}, ${parsed.data.stop}) as stopped`;
    return { stopped: row?.stopped === true };
  });
}

/**
 * The client's own word about the firm's news, on their link (parity CA-099): no marketing, or wanting it again. It
 * never touches the notices of their own lawsuit, which stopLinkNotices stops.
 */
export async function chooseLinkMarketing(
  token: string,
  input: unknown,
): Promise<Answer<{ said: "off" | "on" | "unchanged" }>> {
  const parsed = z.object({ off: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ said: "off" | "on" | "unchanged" }[]>`
      select api.link_marketing(${token}, ${parsed.data.off}) as said`;
    return { said: row?.said ?? "unchanged" };
  });
}

/** A person of the firm answers for the client a question about what the account lacks (parity CA-032). */
export const answerForClient = action(
  z.object({ case: z.uuid(), question: z.uuid(), text: z.string().trim().max(4000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ done: boolean }[]>`
      select api.answer_for_client(${input.case}::uuid, ${input.question}::uuid, ${input.text}) as done`;
    return { complete: row?.done === true };
  },
);

/** A sócio or an advogado goes on without the answers (parity CA-032). */
export const goOnWithoutAnswers = action(z.object({ case: z.uuid() }), async (input, { tx }) => {
  await tx`select api.account_go_on(${input.case}::uuid)`;
  return null;
});

/** A person's data erased at their request (parity CA-098; D10): the name and the CPF stay. */
export const erasePerson = action(z.object({ person: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<
    { counts: Record<string, number> }[]
  >`select api.person_erase(${input.person}::uuid) as counts`;
  return { counts: row?.counts ?? {} };
});

/**
 * A person's data at their request (parity CA-098), as one file; null when the reader may not take it. A write: the
 * database records in the audit who took it.
 */
export async function exportPerson(claims: Claims, id: string): Promise<unknown | null> {
  try {
    const { result } = await write(claims, async (tx) => {
      const [row] = await tx<{ d: unknown }[]>`select api.person_export(${id}::uuid) as d`;
      return row?.d ?? null;
    });
    return result;
  } catch {
    return null;
  }
}

/**
 * A case's planned lawsuit edited and confirmed by a person (TB-016): another forum than the domicile is checked by the
 * rule (@onejur/rules/processo: a reason recorded, the place said), then the database keeps the rest.
 */
export const saveLawsuit = action(
  z.object({
    id: z.uuid(),
    court: z.string().max(10).nullable(),
    comarca: z.string().trim().max(80),
    unit: z.string().trim().max(200),
    kind: z.enum(["juizado", "comum"]).nullable(),
    forumBasis: z.enum(["domicile", "event_place", "defendant_seat", "other"]),
    forumCity: z.string().trim().max(80),
    forumUf: z.string().trim().max(2),
    forumReason: z.string().trim().max(500),
    /** The opposing parties in order, the first the main one (a lawsuit may have more than one). */
    opponents: z.array(z.object({ name: z.string().trim().max(200), doc: z.string().trim().max(30) })).max(10),
    subject: z.string().trim().max(300),
    claimants: z
      .array(z.object({ partyId: z.uuid(), claimCents: z.number().int().min(0).nullable(), freeJustice: z.boolean() }))
      .max(20),
    lawyers: z.array(z.uuid()).max(10),
  }),
  async (input, { tx }) => {
    if (input.forumBasis !== "domicile") {
      const forum = decideForum({
        basis: input.forumBasis,
        domicile: null,
        chosen: { city: input.forumCity, uf: input.forumUf },
        linked: null,
        reason: input.forumReason,
      });
      if (!forum.ok) throw new DatabaseRefusal(`forum_${forum.code}`);
    }
    const fields = {
      court: input.court,
      comarca: input.comarca,
      unit: input.unit,
      kind: input.kind,
      forum_basis: input.forumBasis,
      forum_city: input.forumBasis === "domicile" ? "" : input.forumCity,
      forum_uf: input.forumBasis === "domicile" ? "" : input.forumUf,
      forum_reason: input.forumBasis === "domicile" ? "" : input.forumReason,
      opponents: input.opponents,
      subject: input.subject,
      claimants: input.claimants.map((c) => ({
        party_id: c.partyId,
        claim_cents: c.claimCents,
        free_justice: c.freeJustice,
      })),
      lawyers: input.lawyers,
    };
    await tx`select api.lawsuit_save(${input.id}::uuid, ${tx.json(fields as never)}::jsonb)`;
    return { id: input.id };
  },
);

// ---------- The piece of a planned lawsuit (IA-032 to IA-039) ----------

/** A lawyer asks OneJur to write the petition of a planned lawsuit. */
export const requestPiece = action(z.object({ lawsuit: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.piece_request(${input.lawsuit}::uuid) as id`;
  return { id: row?.id ?? "" };
});

/**
 * A lawyer sends the petition they wrote themselves, ready (the user, 2026-12-17: a case so specific that no model
 * fits): a PDF or a Word document reserved for the lawsuit, then sent straight to storage.
 */
export const startPieceSend = action(
  z.object({
    lawsuit: z.uuid(),
    name: z.string().trim().min(1).max(200),
    mime: z.string().max(120),
    bytes: z.number().int().positive(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.piece_send_reserve(${input.lawsuit}::uuid, ${input.name}, ${input.mime},
        ${input.bytes})`;
    if (!row) throw new Error("reserve_empty");
    const signed = await objectStore(row.bucket).signUpload(row.path);
    if (!signed.ok) throw new Error(signed.code === "unavailable" ? "storage_unavailable" : "storage_refused");
    return { fileId: row.file_id, uploadUrl: signed.url };
  },
);

/** The bytes of the lawyer's petition reached their address: it is the lawsuit's petition, which OneJur makes a PDF. */
export const finishPieceSend = action(z.object({ lawsuit: z.uuid(), file: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ status: string }[]>`
    select api.piece_send_finish(${input.lawsuit}::uuid, ${input.file}::uuid) as status`;
  return { status: row?.status ?? "receiving" };
});

/**
 * A lawyer attaches a proof or a document to a lawsuit (the user, 2026-12-17: the petition came ready with its
 * proofs): a PDF or a photo reserved for the lawsuit, then sent straight to storage. The filing package takes it.
 */
export const startAttachment = action(
  z.object({
    lawsuit: z.uuid(),
    name: z.string().trim().min(1).max(200),
    mime: z.string().max(120),
    bytes: z.number().int().positive(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.attachment_reserve(${input.lawsuit}::uuid, ${input.name}, ${input.mime},
        ${input.bytes})`;
    if (!row) throw new Error("reserve_empty");
    const signed = await objectStore(row.bucket).signUpload(row.path);
    if (!signed.ok) throw new Error(signed.code === "unavailable" ? "storage_unavailable" : "storage_refused");
    return { fileId: row.file_id, uploadUrl: signed.url };
  },
);

/** The bytes of an attachment reached their address: it is the lawsuit's, after the ones it has. */
export const finishAttachment = action(
  z.object({ lawsuit: z.uuid(), file: z.uuid(), label: z.string().trim().max(120).optional() }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.attachment_finish(${input.lawsuit}::uuid, ${input.file}::uuid, ${input.label ?? null}) as id`;
    return { id: row?.id ?? "" };
  },
);

/** A lawyer takes an attachment out of a lawsuit, and its file with it. */
export const removeAttachment = action(z.object({ attachment: z.uuid() }), async (input, { tx }) => {
  await tx`select api.attachment_remove(${input.attachment}::uuid)`;
  return { id: input.attachment };
});

/** A lawyer asks OneJur for a new version, saying what to change (or a piece that failed, again). */
export const revisePiece = action(
  z.object({ piece: z.uuid(), note: z.string().trim().max(2000) }),
  async (input, { tx }) => {
    await tx`select api.piece_revise(${input.piece}::uuid, ${input.note || null})`;
    return { id: input.piece };
  },
);

/**
 * A lawyer's own version of a piece: read by the rule @onejur/rules/peca against the library the piece may cite, so
 * the gate is the same whoever wrote the text, and kept with its hash, which the approval names. With the version the
 * text began from, a version written meanwhile is never saved over (piece_version_changed).
 */
export const savePiece = action(
  z.object({ piece: z.uuid(), body: z.string().max(300000), base: z.number().int().positive().optional() }),
  async (input, { tx }) => {
    const [keys] = await tx<{ k: string[] }[]>`select api.piece_library_keys(${input.piece}::uuid) as k`;
    const reading = readPiece(input.body, new Set(keys?.k ?? []));
    const hash = createHash("sha256").update(input.body, "utf8").digest("hex");
    const [row] = await tx<{ n: number }[]>`
      select api.piece_save(${input.piece}::uuid, ${input.body}, ${tx.json(reading as never)}::jsonb, ${hash},
                            ${input.base ?? null}::int) as n`;
    return { version: row?.n ?? 0, hash, blockers: reading.blockers };
  },
);

/** A lawyer approves the version and hash they read. */
export const approvePiece = action(
  z.object({ piece: z.uuid(), version: z.number().int().positive(), hash: z.string().regex(/^[0-9a-f]{64}$/u) }),
  async (input, { tx }) => {
    await tx`select api.piece_approve(${input.piece}::uuid, ${input.version}, ${input.hash})`;
    return { id: input.piece };
  },
);

/** A lawyer takes on, for the version and hash they read, the sources the library does not answer for (IA-041). */
export const assumePieceSources = action(
  z.object({
    piece: z.uuid(),
    version: z.number().int().positive(),
    hash: z.string().regex(/^[0-9a-f]{64}$/u),
    keys: z.array(z.string().max(200)).min(1).max(100),
  }),
  async (input, { tx }) => {
    await tx`select api.piece_assume(${input.piece}::uuid, ${input.version}, ${input.hash}, ${input.keys}::text[])`;
    return { id: input.piece };
  },
);

/** The client confirms on their link the facts of the petition, or says what is wrong in them (IA-044). */
export async function answerLinkPieceFacts(token: string, input: unknown): Promise<Answer<{ answer: string }>> {
  const parsed = z
    .object({ answer: z.enum(["confirmed", "contested"]), note: z.string().trim().max(2000).optional().default("") })
    .safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ answer: string }[]>`
      select api.link_piece_facts_answer(${token}, ${parsed.data.answer}, ${parsed.data.note || null}) as answer`;
    return { answer: row?.answer ?? parsed.data.answer };
  });
}

/** A lawyer waives the client's check of the petition's facts, saying why (IA-044). */
export const waivePieceFacts = action(
  z.object({ piece: z.uuid(), reason: z.string().trim().max(500) }),
  async (input, { tx }) => {
    await tx`select api.piece_facts_waive(${input.piece}::uuid, ${input.reason})`;
    return { id: input.piece };
  },
);

/** A lawyer gives up a piece, saying why; its versions stay to be read (IA-046). */
export const discardPiece = action(
  z.object({ piece: z.uuid(), reason: z.string().trim().max(500) }),
  async (input, { tx }) => {
    await tx`select api.piece_discard(${input.piece}::uuid, ${input.reason})`;
    return { id: input.piece };
  },
);

/** A lawyer reopens an approval whose PDF did not go out yet (IA-046). */
export const reopenPiece = action(z.object({ piece: z.uuid() }), async (input, { tx }) => {
  await tx`select api.piece_reopen(${input.piece}::uuid)`;
  return { id: input.piece };
});

/** A person approves the court's system OneJur named for a lawsuit, or does not, saying why (parity TB-017). */
export const decideLawsuitSystem = action(
  z.object({ id: z.uuid(), approve: z.boolean(), reason: z.string().trim().max(500) }),
  async (input, { tx }) => {
    await tx`select api.lawsuit_system_decide(${input.id}::uuid, ${input.approve}, ${input.reason || null})`;
    return { id: input.id };
  },
);

/**
 * A person names the court's system a planned lawsuit goes to, where OneJur's is not it (parity TB-017, TB-A04): one the
 * court has, with why; approved by them, and OneJur never names another over it.
 */
export const nameLawsuitSystem = action(
  z.object({
    id: z.uuid(),
    system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
    reason: z.string().trim().max(500),
  }),
  async (input, { tx }) => {
    await tx`select api.lawsuit_system_name(${input.id}::uuid, ${input.system}, ${input.reason})`;
    return { id: input.id };
  },
);

/** A lawyer confirms or writes the class and the subject of a lawsuit of an area (parity TB-019). */
export const confirmLawsuitClass = action(
  z.object({ id: z.uuid(), className: z.string().trim().max(80), subject: z.string().trim().max(300) }),
  async (input, { tx }) => {
    await tx`select api.lawsuit_class_confirm(${input.id}::uuid, ${input.className}, ${input.subject})`;
    return { id: input.id };
  },
);
