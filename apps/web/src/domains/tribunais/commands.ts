// The commands of the publications and the deadlines (parity TB-023 to TB-046; docs/PLANO.md F6). A page's
// "use server" file calls these; the database decides who may and keeps the trail.
import { z } from "zod";
import type { TransactionSql } from "postgres";
import { action, refusalCode } from "../../infra/action.ts";
import { serverCustody } from "../../infra/custody.ts";
import { asServer } from "../../infra/db.ts";
import { currentClaims } from "../../infra/session.ts";
import { beginCustody } from "../identidade/index.ts";

const CATEGORIES = ["prazo", "audiencia", "decisao", "pagamento", "ciencia", "outro"] as const;
const text = (max: number) => z.string().trim().max(max);

export const triagePublication = action(
  z.object({ publication: z.uuid(), category: z.enum(CATEGORIES) }),
  async (input, { tx }) => {
    await tx`select api.publication_triage(${input.publication}::uuid, ${input.category})`;
    return { publication: input.publication, category: input.category };
  },
);

export const ackPublication = action(z.object({ publication: z.uuid() }), async (input, { tx }) => {
  await tx`select api.publication_ack(${input.publication}::uuid)`;
  return { publication: input.publication };
});

export const settlePublicationDeadline = action(
  z.object({ publication: z.uuid(), deadline: z.uuid().nullable(), reason: text(300) }),
  async (input, { tx }) => {
    await tx`select api.publication_settle_deadline(${input.publication}::uuid, ${input.deadline}::uuid, ${input.reason})`;
    return { publication: input.publication };
  },
);

export const readDjenNow = action(z.object({ registration: z.uuid().nullable() }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.djen_read_now(${input.registration}::uuid) as n`;
  return { count: Number(row?.n ?? 0) };
});

export const saveDeadline = action(
  z.object({
    lawsuit: z.uuid(),
    act: text(60).nullable(),
    title: text(160),
    days: z.coerce.number().int().min(1).max(365).nullable(),
    counting: z.enum(["business", "calendar"]).nullable(),
    startOn: z.iso.date().nullable(),
    publication: z.uuid().nullable(),
  }),
  async (input, { tx }) => {
    const payload = {
      act: input.act || null,
      title: input.title || null,
      days: input.days,
      counting: input.counting,
      start_on: input.startOn,
      publication: input.publication,
      trigger: input.publication ? "publication" : "day",
    };
    const [row] = await tx<{ id: string }[]>`
      select api.deadline_save(${input.lawsuit}::uuid, ${tx.json(payload)}::jsonb) as id`;
    return { id: row?.id ?? "" };
  },
);

export const confirmDeadline = action(
  z.object({ deadline: z.uuid(), day: z.iso.date(), reason: text(500) }),
  async (input, { tx }) => {
    await tx`select api.deadline_confirm(${input.deadline}::uuid, ${input.day}::date, ${input.reason || null})`;
    return { deadline: input.deadline, day: input.day };
  },
);

export const closeDeadline = action(
  z.object({ deadline: z.uuid(), how: z.enum(["done", "reopen", "cancel"]), reason: text(500) }),
  async (input, { tx }) => {
    await tx`select api.deadline_close(${input.deadline}::uuid, ${input.how}, ${input.reason || null})`;
    return { deadline: input.deadline, how: input.how };
  },
);

export const recountDeadline = action(
  z.object({ deadline: z.uuid(), portalOn: z.iso.date().nullable() }),
  async (input, { tx }) => {
    await tx`select api.deadline_recount(${input.deadline}::uuid, ${input.portalOn}::date)`;
    return { deadline: input.deadline };
  },
);

export const saveHearing = action(
  z.object({
    lawsuit: z.uuid(),
    hearing: z.uuid().nullable(),
    kind: z.enum(["conciliacao", "instrucao", "una", "outra"]),
    day: z.iso.date(),
    time: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/u),
    mode: z.enum(["presencial", "videoconferencia", "hibrida"]),
    place: text(300),
    link: text(500),
  }),
  async (input, { tx }) => {
    const payload = {
      kind: input.kind,
      day: input.day,
      time: input.time,
      mode: input.mode,
      place: input.place,
      link: input.link,
    };
    const [row] = await tx<{ id: string }[]>`
      select api.hearing_save(${input.lawsuit}::uuid, ${input.hearing}::uuid, ${tx.json(payload)}::jsonb) as id`;
    return { id: row?.id ?? "" };
  },
);

export const setHearingAttendee = action(
  z.object({
    hearing: z.uuid(),
    user: z.uuid().nullable(),
    contact: z.uuid().nullable(),
    name: text(120),
    phone: text(30),
  }),
  async (input, { tx }) => {
    const fresh = input.name ? { name: input.name, phone: input.phone } : null;
    await tx`select api.hearing_attendee(${input.hearing}::uuid, ${input.user}::uuid, ${input.contact}::uuid,
      ${fresh === null ? null : tx.json(fresh)}::jsonb)`;
    return { hearing: input.hearing };
  },
);

export const saveHearingResult = action(
  z.object({
    hearing: z.uuid(),
    result: z.enum(["acordo", "sem_acordo", "instrucao", "sentenca", "outro", "cancelada"]),
    note: text(2000),
    settlementCents: z.number().int().positive().nullable(),
    settlementDueOn: z.iso.date().nullable(),
  }),
  async (input, { tx }) => {
    const payload = {
      result: input.result,
      note: input.note,
      settlement_cents: input.settlementCents,
      settlement_due_on: input.settlementDueOn,
    };
    await tx`select api.hearing_result(${input.hearing}::uuid, ${tx.json(payload)}::jsonb)`;
    return { hearing: input.hearing, result: input.result };
  },
);

export const saveSession = action(
  z.object({
    lawsuit: z.uuid(),
    sessionKind: z.enum(["virtual", "presencial"]),
    day: z.iso.date(),
    hour: text(5),
    pautaOn: z.iso.date().nullable(),
  }),
  async (input, { tx }) => {
    const payload = { session_kind: input.sessionKind, day: input.day, hour: input.hour, pauta_on: input.pautaOn };
    const [row] = await tx<{ id: string }[]>`
      select api.session_save(${input.lawsuit}::uuid, ${tx.json(payload)}::jsonb) as id`;
    return { id: row?.id ?? "" };
  },
);

export const setSessionOral = action(
  z.object({ session: z.uuid(), oral: z.enum(["registered", "declined", "pending", "withdrawn"]) }),
  async (input, { tx }) => {
    await tx`select api.session_oral(${input.session}::uuid, ${input.oral})`;
    return { session: input.session, oral: input.oral };
  },
);

export const requestPackage = action(z.object({ lawsuit: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.package_request(${input.lawsuit}::uuid) as id`;
  return { id: row?.id ?? "" };
});

export const saveReceipt = action(
  z.object({
    lawsuit: z.uuid(),
    number: text(30),
    day: z.iso.date(),
    before: z.boolean(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.filing_receipt(${input.lawsuit}::uuid, ${input.number}, ${input.day}::date, null, ${input.before}) as id`;
    return { id: row?.id ?? "" };
  },
);

export const setFirmFilingWays = action(
  z.object({ ways: z.array(z.enum(["browser", "extension", "hand"])).max(3) }),
  async (input, { tx }) => {
    await tx`select api.set_firm_filing_ways(${input.ways}::text[])`;
    return { ways: input.ways };
  },
);

export const setMyFilingWay = action(
  z.object({
    court: z.string().regex(/^[A-Z0-9]{2,8}$/u),
    system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
    way: z.enum(["browser", "extension", "hand"]),
  }),
  async (input, { tx }) => {
    await tx`select api.set_my_filing_way(${input.court}, ${input.system}, ${input.way})`;
    return { way: input.way };
  },
);

export const approveBatch = action(
  z.object({
    court: z.string().regex(/^[A-Z0-9]{2,8}$/u),
    system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
    packages: z.array(z.uuid()).min(1).max(50),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.batch_approve(${input.court}, ${input.system}, ${input.packages}::uuid[]) as id`;
    return { id: row?.id ?? "" };
  },
);

export const stopBatch = action(z.object({ batch: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.batch_stop(${input.batch}::uuid) as n`;
  return { released: Number(row?.n ?? 0) };
});

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/u;
type Answer<T> = { ok: true; data: T } | { ok: false; code: string };

async function byToken<T>(token: string, work: (tx: TransactionSql) => Promise<T>): Promise<Answer<T>> {
  if (!TOKEN.test(token)) return { ok: false, code: "link_invalid" };
  try {
    return { ok: true, data: await asServer(work) };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

const STEPS = [
  "distribuicao",
  "audiencia",
  "audiencia_realizada",
  "manifestacao",
  "sentenca",
  "sentenca_parcial",
  "sentenca_improcedente",
  "acordo",
  "recurso_re",
  "transito",
  "alvara",
  "arquivamento",
] as const;
export type CourtStep = (typeof STEPS)[number];

/** The test court receives a package a lawyer's batch sent it, and gives the number (TB-105). */
export async function testCourtReceive(token: string, submission: unknown): Promise<Answer<{ number: string }>> {
  const parsed = z.uuid().safeParse(submission);
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ n: string }[]>`select test.court_receive(${token}, ${parsed.data}::uuid) as n`;
    return { number: row?.n ?? "" };
  });
}

/** One step of the test court on a lawsuit it holds (TB-105). */
export async function testCourtStep(token: string, lawsuit: unknown, step: unknown): Promise<Answer<{ step: string }>> {
  const parsed = z.object({ lawsuit: z.uuid(), step: z.enum(STEPS) }).safeParse({ lawsuit, step });
  if (!parsed.success) return { ok: false, code: "invalid" };
  return byToken(token, async (tx) => {
    const [row] = await tx<{ s: string }[]>`
      select test.court_step(${token}, ${parsed.data.lawsuit}::uuid, ${parsed.data.step}) as s`;
    return { step: row?.s ?? parsed.data.step };
  });
}

/**
 * A lawyer gives their own login at a court's system, for OneJur's browser (parity TB-088; custody 2): the custody is
 * started at aal2 for themself, then the login is sealed with the court's public keys, so the app never reads it back
 * and only OneJur's browser opens it, for a batch the lawyer approved. Nothing of it is kept here or returned.
 */
export async function giveCourtLogin(input: unknown): Promise<{ ok: true } | { ok: false; code: string }> {
  const parsed = z
    .object({
      court: z.string().regex(/^[A-Z0-9]{2,8}$/u),
      system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
      login: z.string().trim().min(3).max(120),
      password: z.string().min(4).max(200),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, code: "login_invalid" };
  const { court, system, login, password } = parsed.data;
  const claims = await currentClaims();
  if (!claims) return { ok: false, code: "no_session" };
  const started = await beginCustody({
    custody: "court_login",
    provider: `court.${court.toLowerCase()}.${system}`,
    label: `${court} ${system}`,
  });
  if (!started.ok) return { ok: false, code: started.code };
  const sealed = await serverCustody().sealCourtLogin(
    { orgId: started.data.orgId, connectionId: started.data.connectionId, ownerId: claims.sub },
    { login, password },
  );
  return sealed.kind === "sealed" ? { ok: true } : { ok: false, code: sealed.code };
}

export const endCourtLogin = action(z.object({ connection: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.end_custody(${input.connection}::uuid) as outcome`;
  return { outcome: row?.outcome ?? "unchanged" };
});
