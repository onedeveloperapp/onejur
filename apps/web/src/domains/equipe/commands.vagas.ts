// What the team's part "vagas" writes (docs/PLANO.md F11; parity TR-067 to TR-071): a vacancy saved, published and
// closed; a résumé reserved and a candidate added by hand or from the talent bank; a candidate moved on the board, said
// "não seguiu", a mark corrected with the reason, a comment, and who leaves the talent bank; and, by a vacancy's public
// link with no session, a résumé reserved and the candidacy sent. Each through action() (or the app's server role for
// the public link) and an api command that checks who may again. The rule vaga-v1 runs here, the one copy
// (packages/rules): each criterion goes to the database with what the rule said of it and the rule's version, when the
// vacancy is saved and again, read in the same transaction, when it is published.
import { CANDIDATE_STAGES, criteriaChecks, HIRING_RULE_VERSION } from "@onejur/rules/vaga";
import type { TransactionSql } from "postgres";
import { z } from "zod";
import { action, refusalCode, type Envelope } from "../../infra/action.ts";
import { asServer } from "../../infra/db.ts";
import { objectStore } from "../../infra/storage.ts";
import { BONDS, HIRING_LIMITS as L, MARK_STATES } from "./views/vagas-tipos.ts";

type Json = Parameters<TransactionSql["json"]>[0];

const uuid = z.uuid();
const oneLine = (min: number, max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/gu, " ").trim())
    .pipe(z.string().min(min).max(max));

export const vacancyFields = z.object({
  id: uuid.nullable(),
  title: oneLine(L.title.min, L.title.max),
  bond: z.enum(BONDS).nullable(),
  cost_center_id: uuid.nullable(),
  about: z.string().trim().max(L.about.max),
  criteria: z.array(oneLine(L.criterion.min, L.criterion.max)).max(L.criteria.max),
  interviewers: z.array(uuid).max(L.interviewers.max),
});

/**
 * A vacancy written by who manages the selection (TR-067): each criterion with what vaga-v1 says of it, kept with the
 * rule's version; a draft may hold a criterion the rule flags, said beside it on the panel, and never opens with one.
 */
export const saveVacancy = action(vacancyFields, async (input, { tx }) => {
  const fields = {
    title: input.title,
    bond: input.bond,
    cost_center_id: input.cost_center_id,
    about: input.about,
    rule: HIRING_RULE_VERSION,
    criteria: criteriaChecks(input.criteria),
    interviewers: [...new Set(input.interviewers)],
  };
  const [row] = await tx<{ id: string }[]>`
    select api.vacancy_save(${input.id}::uuid, ${tx.json(fields as Json)}::jsonb) as id`;
  return { id: row?.id ?? null };
});

/**
 * A draft published (TR-067, TR-068): its criteria read in this transaction and checked by vaga-v1 again, what the rule
 * said kept with each; a criterion the rule flags keeps it closed (protected_criterion). Answers the public token.
 */
export const publishVacancy = action(z.object({ id: uuid }), async (input, { tx }) => {
  const criteria = await tx<{ id: string; text: string }[]>`
    select c.id, c.text from work.vacancy_criteria c where c.vacancy_id = ${input.id} order by c.position`;
  const checks = criteriaChecks(criteria.map((c) => c.text)).map((check, index) => ({
    id: criteria[index]!.id,
    factor: check.factor,
  }));
  const [row] = await tx<{ token: string }[]>`
    select api.vacancy_publish(${input.id}::uuid, ${HIRING_RULE_VERSION}, ${tx.json(checks as Json)}::jsonb) as token`;
  return { token: row?.token ?? null };
});

/** A vacancy closed (TR-071): who agreed to the talent bank stays, the others leave with their résumé. */
export const closeVacancy = action(z.object({ id: uuid }), async (input, { tx }) => {
  const [row] = await tx<{ v: { removed: number; kept: number } }[]>`select api.vacancy_close(${input.id}::uuid) as v`;
  return row?.v ?? { removed: 0, kept: 0 };
});

const resumeFile = z.object({
  name: z.string().trim().min(1).max(L.fileName.max),
  mime: z.string().max(120),
  bytes: z
    .number()
    .int()
    .positive()
    .max(L.fileBytes.max * 2),
});

/** The reservation of a résumé sent by hand, by who manages the selection. */
export const reserveResume = action(resumeFile, async (input, { tx }) => {
  const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
    select file_id, bucket, path from api.hiring_file_reserve(${input.name}, ${input.mime}, ${input.bytes})`;
  if (!row) throw new Error("reserve_empty");
  return { fileId: row.file_id, bucket: row.bucket, path: row.path };
});

/**
 * A résumé sent by hand: reserved, then the address its bytes go to, signed after the reservation committed (when
 * Storage does not answer, the reservation expires by itself). The file joins a candidate by `addCandidate`.
 */
export async function startResumeUpload(input: unknown): Promise<Envelope<{ fileId: string; uploadUrl: string }>> {
  const reserved = await reserveResume(input);
  if (!reserved.ok) return reserved;
  const signed = await objectStore(reserved.data.bucket).signUpload(reserved.data.path);
  if (!signed.ok) return { ok: false, code: signed.code === "unavailable" ? "storage_unavailable" : "storage_refused" };
  return { ok: true, data: { fileId: reserved.data.fileId, uploadUrl: signed.url }, marks: reserved.marks };
}

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(L.email.max)
  .refine((value) => value === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(value), "email");
const optionalPhone = z
  .string()
  .transform((value) => value.replace(/\D/gu, ""))
  .refine((value) => value === "" || (value.length >= L.phone.min && value.length <= L.phone.max), "phone");

/**
 * A candidate added to an open vacancy by who manages the selection (TR-070, TR-071): by hand or sent by somebody,
 * with the résumé reserved above, or a person of the talent bank, who comes with their agreement and their résumé.
 * OneJur reads the résumé next.
 */
export const addCandidate = action(
  z.discriminatedUnion("source", [
    z.object({
      vacancy: uuid,
      source: z.enum(["manual", "indicacao"]),
      name: oneLine(L.name.min, L.name.max),
      email: optionalEmail,
      phone: optionalPhone,
      file: uuid.nullable(),
    }),
    z.object({ vacancy: uuid, source: z.literal("banco"), candidate: uuid }),
  ]),
  async (input, { tx }) => {
    const fields =
      input.source === "banco"
        ? { source: "banco", candidate: input.candidate }
        : { source: input.source, name: input.name, email: input.email, phone: input.phone };
    const file = input.source === "banco" ? null : input.file;
    const [row] = await tx<{ id: string }[]>`
      select api.candidate_add(${input.vacancy}::uuid, ${tx.json(fields as Json)}::jsonb, ${file}::uuid) as id`;
    return { id: row?.id ?? null };
  },
);

/** A candidate moved on the board by a person (TR-070): only a person moves a candidate. */
export const moveCandidate = action(
  z.object({ candidate: uuid, stage: z.enum(CANDIDATE_STAGES) }),
  async (input, { tx }) => {
    const [row] = await tx<{ stage: string }[]>`
      select api.candidate_move(${input.candidate}::uuid, ${input.stage}) as stage`;
    return { stage: row?.stage ?? input.stage };
  },
);

/** "Não seguiu" (TR-070): the candidate leaves the board's work, and comes back by being moved. */
export const candidateNotFollowed = action(z.object({ candidate: uuid }), async (input, { tx }) => {
  await tx`select api.candidate_not_followed(${input.candidate}::uuid)`;
  return { done: true };
});

/** A mark OneJur read, corrected by a person with the reason (TR-070). */
export const correctMark = action(
  z.object({ mark: uuid, state: z.enum(MARK_STATES), reason: oneLine(L.reason.min, L.reason.max) }),
  async (input, { tx }) => {
    await tx`select api.candidate_mark_correct(${input.mark}::uuid, ${input.state}, ${input.reason})`;
    return { done: true };
  },
);

/** A comment on a candidate after the talk (TR-070). */
export const commentCandidate = action(
  z.object({ candidate: uuid, body: z.string().trim().min(L.comment.min).max(L.comment.max) }),
  async (input, { tx }) => {
    const [row] = await tx<
      { id: string }[]
    >`select api.candidate_comment(${input.candidate}::uuid, ${input.body}) as id`;
    return { id: row?.id ?? null };
  },
);

/** A person leaves the talent bank, by asking the firm (TR-071). */
export const leaveTalentBank = action(z.object({ candidate: uuid }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.candidate_bank_leave(${input.candidate}::uuid) as s`;
  return { outcome: row?.s ?? "left" };
});

// ---------- The vacancy's public link (TR-068) ----------
// The app's server role runs them, never a session; the token is resolved once by the database, which answers the same
// refusal (link_closed) for any token that opens nothing now.

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/u;
type Answer<T> = { ok: true; data: T } | { ok: false; code: string };

async function byToken<T>(token: string, work: (tx: TransactionSql) => Promise<T>): Promise<Answer<T>> {
  if (!TOKEN.test(token)) return { ok: false, code: "link_closed" };
  try {
    return { ok: true, data: await asServer(work) };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

/** The public page reserves the upload of a résumé and gets the address its bytes go to. */
export async function startApplicationUpload(
  token: string,
  input: unknown,
): Promise<Answer<{ fileId: string; uploadUrl: string }>> {
  const parsed = resumeFile.safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const reserved = await byToken(token, async (tx) => {
    const [row] = await tx<{ file_id: string; bucket: string; path: string }[]>`
      select file_id, bucket, path from api.vacancy_apply_reserve(${token}, ${parsed.data.name}, ${parsed.data.mime},
        ${parsed.data.bytes})`;
    if (!row) throw new Error("reserve_empty");
    return row;
  });
  if (!reserved.ok) return reserved;
  const signed = await objectStore(reserved.data.bucket).signUpload(reserved.data.path);
  if (!signed.ok) return { ok: false, code: signed.code === "unavailable" ? "storage_unavailable" : "storage_refused" };
  return { ok: true, data: { fileId: reserved.data.file_id, uploadUrl: signed.url } };
}

export const applicationFields = z.object({
  name: oneLine(L.name.min, L.name.max),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(L.email.max)
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/u),
  phone: z
    .string()
    .transform((value) => value.replace(/\D/gu, ""))
    .pipe(z.string().min(L.phone.min).max(L.phone.max)),
  bank: z.boolean(),
  /** The very words of the talent bank's agreement the page showed, kept with the agreement. */
  bank_text: z.string().trim().max(L.bankText.max),
  file: uuid,
});

/** The candidacy sent by the vacancy's public link (TR-068): the candidate enters the first column, OneJur reads next. */
export async function applyToVacancy(token: string, input: unknown): Promise<Answer<{ state: string }>> {
  const parsed = applicationFields.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { ok: false, code: typeof field === "string" ? `${field}_invalid` : "invalid" };
  }
  const { file, ...fields } = parsed.data;
  return byToken(token, async (tx) => {
    const [row] = await tx<{ s: string }[]>`
      select api.vacancy_apply(${token}, ${tx.json({ ...fields, bank: fields.bank ? "true" : "false" } as Json)}::jsonb,
        ${file}::uuid) as s`;
    return { state: row?.s ?? "applied" };
  });
}
