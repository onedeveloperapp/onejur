// The commands of the publications and the deadlines (parity TB-023 to TB-046; docs/PLANO.md F6). A page's
// "use server" file calls these; the database decides who may and keeps the trail.
import { z } from "zod";
import type { TransactionSql } from "postgres";
import { CalendarAuthError, CalendarUnavailableError } from "@onejur/calendar/types";
import { certificateFacts } from "@onejur/psc/certificate";
import { challengeOf, newState, newVerifier } from "@onejur/psc/pkce";
import { PscError } from "@onejur/psc/types";
import { action, operatorAction, refusalCode } from "../../infra/action.ts";
import { calendarProvider } from "../../infra/calendar.ts";
import { readPfx } from "@onejur/connectors";
import { serverCustody, serverMni } from "../../infra/custody.ts";
import { asServer, DatabaseRefusal } from "../../infra/db.ts";
import { pscProvider, type PscRow } from "../../infra/psc.ts";
import { currentClaims, requestOrigin } from "../../infra/session.ts";
import { serverVault } from "../../infra/vault.ts";
import { beginCustody } from "../identidade/index.ts";
import { hashOf, mintLinkCode } from "./extension-tokens.ts";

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
    /** A new hearing the publication of its lawsuit marked (the Agenda's list of what owes one, TR-043). */
    publication: z.uuid().nullable().optional(),
  }),
  async (input, { tx }) => {
    const payload = {
      kind: input.kind,
      day: input.day,
      time: input.time,
      mode: input.mode,
      place: input.place,
      link: input.link,
      publication: input.publication ?? null,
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

/** OneJur asked to read the DJEN of the person's registrations for the firm's setup's areas (TB-035). */
export const askFirmXray = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.firm_xray_ask() as n`;
  return { asked: row?.n ?? 0 };
});

/** The name or the WhatsApp of who goes to a hearing with no account, corrected (TB-111). */
export const saveHearingContact = action(
  z.object({ contact: z.uuid(), name: text(120), phone: text(30) }),
  async (input, { tx }) => {
    await tx`select api.hearing_contact_save(${input.contact}::uuid, ${input.name}, ${input.phone})`;
    return {};
  },
);

/** Who goes to a hearing with no account, taken off the firm's list (TB-111). */
export const removeHearingContact = action(z.object({ contact: z.uuid() }), async (input, { tx }) => {
  await tx`select api.hearing_contact_remove(${input.contact}::uuid)`;
  return {};
});

/** A lawyer of the lawsuit asks OneJur to sign the package's files, where the firm keeps that a person's (TB-113). */
export const askPackageSign = action(z.object({ package: z.uuid() }), async (input, { tx }) => {
  await tx`select api.package_sign(${input.package}::uuid)`;
  return {};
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

// An automated way turned on, by the firm or by a lawyer, carries `aware`: the person read the risk on the courts'
// screens where the screen asked it (api.set_firm_filing_ways, api.set_my_filing_way refuse filing_risk_unaware).
export const setFirmFilingWays = action(
  z.object({ ways: z.array(z.enum(["browser", "extension", "hand"])).max(3), aware: z.boolean().optional() }),
  async (input, { tx }) => {
    await tx`select api.set_firm_filing_ways(${input.ways}::text[], ${input.aware ?? false})`;
    return { ways: input.ways };
  },
);

export const setMyFilingWay = action(
  z.object({
    court: z.string().regex(/^[A-Z0-9]{2,8}$/u),
    system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
    way: z.enum(["browser", "extension", "hand"]),
    aware: z.boolean().optional(),
  }),
  async (input, { tx }) => {
    await tx`select api.set_my_filing_way(${input.court}, ${input.system}, ${input.way}, ${input.aware ?? false})`;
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

/** Who manages the firm starts giving its MNI credential for a court whose channel is open (D53), at aal2. */
const beginMni = action(z.object({ court: z.string().regex(/^[A-Z0-9]{2,8}$/u) }), async (input, { tx }) => {
  const [row] = await tx<{ b: { connection_id: string; org_id: string; cnpj: string | null } }[]>`
    select api.mni_credential_begin(${input.court}) as b`;
  if (!row?.b) throw new DatabaseRefusal("not_found");
  return { connectionId: row.b.connection_id, orgId: row.b.org_id, cnpj: row.b.cnpj };
});

/** The most bytes of the firm's e-CNPJ A1 file OneJur takes: a PFX of one certificate and its key is far smaller. */
const PFX_MAX_BYTES = 12_000;

/**
 * Who manages the firm gives OneJur the credential the court granted the firm for its channel (the owner, 2026-12-15,
 * D53): the court's id and password, or the firm's own e-CNPJ A1 with its password, never a lawyer's login. A
 * certificate is read here first: its password opens it, it is a company's, of the firm's CNPJ when the firm gave
 * one, and still valid; it is then sealed with the browser's public key, so this server cannot read it back, and lives
 * until its own end. What is kept beside the seal (its kind, the holder, the CNPJ) is never a secret.
 */
export async function giveMniCredential(input: unknown): Promise<{ ok: true } | { ok: false; code: string }> {
  const parsed = z
    .discriminatedUnion("kind", [
      z.object({
        court: z.string().regex(/^[A-Z0-9]{2,8}$/u),
        kind: z.literal("password"),
        manifestante: z.string().trim().min(3).max(120),
        senha: z.string().min(4).max(200),
      }),
      z.object({
        court: z.string().regex(/^[A-Z0-9]{2,8}$/u),
        kind: z.literal("certificate"),
        pfx: z.instanceof(Uint8Array),
        senha: z.string().min(1).max(200),
      }),
    ])
    .safeParse(input);
  if (!parsed.success) return { ok: false, code: "mni_fields" };
  const given = parsed.data;
  const claims = await currentClaims();
  if (!claims) return { ok: false, code: "no_session" };

  let pfx: string | null = null;
  let metadata: Record<string, string> = { kind: given.kind };
  let expiresAt: string | null = null;
  if (given.kind === "certificate") {
    if (given.pfx.byteLength === 0 || given.pfx.byteLength > PFX_MAX_BYTES)
      return { ok: false, code: "certificate_too_large" };
    pfx = Buffer.from(given.pfx).toString("base64");
    const opened = readPfx(pfx, given.senha);
    if (!opened.ok) return { ok: false, code: opened.code };
    let facts: ReturnType<typeof certificateFacts>;
    try {
      facts = certificateFacts(opened.certificatePem);
    } catch {
      return { ok: false, code: "certificate_invalid" };
    }
    if (!facts.cnpj || facts.authority) return { ok: false, code: "certificate_not_company" };
    if (facts.validUntil.getTime() <= Date.now()) return { ok: false, code: "certificate_expired" };
    expiresAt = facts.validUntil.toISOString();
    metadata = {
      kind: "certificate",
      holder: facts.holderName.slice(0, 200),
      cnpj: facts.cnpj,
      valid_until: expiresAt,
    };
  }

  const started = await beginMni({ court: given.court });
  if (!started.ok) return { ok: false, code: started.code };
  if (given.kind === "certificate" && started.data.cnpj && started.data.cnpj !== metadata.cnpj) {
    return { ok: false, code: "certificate_other_firm" };
  }
  const sealed = await serverMni(claims.sub).seal(
    { orgId: started.data.orgId, connectionId: started.data.connectionId },
    given.kind === "password"
      ? { kind: "password", manifestante: given.manifestante, senha_manifestante: given.senha }
      : { kind: "certificate", certificado_pfx: pfx ?? "", senha_certificado: given.senha },
    { expiresAt, metadata },
  );
  return sealed.kind === "sealed" ? { ok: true } : { ok: false, code: sealed.code };
}

export const endCourtLogin = action(z.object({ connection: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.end_custody(${input.connection}::uuid) as outcome`;
  return { outcome: row?.outcome ?? "unchanged" };
});

export const declareLawyerCpf = action(z.object({ cpf: text(20) }), async (input, { tx }) => {
  await tx`select api.declare_lawyer_cpf(${input.cpf})`;
  return { declared: true };
});

const DAY_SECONDS = 86_400;

/**
 * A lawyer starts authorizing OneJur at the PSC of their own cloud certificate (parity TB-074; custody 1), at aal2:
 * their custody is started, the state and the PKCE verifier kept on the server for ten minutes, and the PSC's address
 * returned, where they authorize with their own factors, which never pass through OneJur. For at most 7 days.
 */
export async function startCloudSignature(
  input: unknown,
): Promise<{ ok: true; url: string } | { ok: false; code: string }> {
  const parsed = z.object({ provider: z.string().regex(/^[a-z][a-z0-9]{1,30}$/u) }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "psc_unknown" };
  const verifier = newVerifier();
  const state = newState();
  const kept = await beginSignature({ provider: parsed.data.provider, state, verifier });
  if (!kept.ok) return { ok: false, code: kept.code };
  const psc = await pscProvider(kept.data, kept.data.stand_ins);
  if (!psc) return { ok: false, code: "psc_unavailable" };
  const url = psc.provider.authorizeUrl({
    clientId: psc.clientId,
    redirectUri: `${await requestOrigin()}/api/psc/retorno`,
    state,
    codeChallenge: challengeOf(verifier),
    scope: "signature_session",
    lifetimeSeconds: 7 * DAY_SECONDS,
    loginHint: kept.data.cpf ?? undefined,
  });
  return { ok: true, url };
}

/** The custody started and the authorization in course kept, in one transaction of the lawyer's own session. */
const beginSignature = action(
  z.object({ provider: z.string().regex(/^[a-z][a-z0-9]{1,30}$/u), state: z.string(), verifier: z.string() }),
  async (input, { tx }) => {
    const [begun] = await tx<{ s: { connection_id: string } }[]>`
      select api.begin_custody('cloud_signature', ${`psc.${input.provider}`}, ${input.provider}) as s`;
    const [row] = await tx<{ r: (PscRow & { cpf: string | null; stand_ins: boolean }) | null }[]>`
      select api.psc_pending_save(${begun!.s.connection_id}::uuid, ${input.provider}, ${input.state},
        ${input.verifier}) as r`;
    if (!row?.r) throw new DatabaseRefusal("psc_unknown");
    return row.r;
  },
);

const takePending = action(z.object({ state: z.string().max(200) }), async (input, { tx }) => {
  const [row] = await tx<
    {
      p:
        | (PscRow & { org_id: string; connection: string; verifier: string; cpf: string | null; stand_ins: boolean })
        | null;
    }[]
  >`
    select api.psc_pending_take(${input.state}) as p`;
  if (!row?.p) throw new DatabaseRefusal("psc_return_unknown");
  return row.p;
});

const signatureReady = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.cloud_signature_ready() as n`;
  return { packages: Number(row?.n ?? 0) };
});

/**
 * The return from the PSC (parity TB-074): the authorization in course taken once, the code exchanged with the
 * verifier, the certificate read and taken only when it is the declared CPF's, and the session's token sealed in the
 * vault as the lawyer's custody until it ends (at most 7 days). The packages waiting for their files signed are signed.
 */
export async function finishCloudSignature(input: unknown): Promise<{ ok: true } | { ok: false; code: string }> {
  const parsed = z.object({ code: z.string().min(4).max(2000), state: z.string().min(10).max(200) }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "psc_return_unknown" };
  const claims = await currentClaims();
  if (!claims) return { ok: false, code: "no_session" };
  const pending = await takePending({ state: parsed.data.state });
  if (!pending.ok) return { ok: false, code: pending.code };
  const p = pending.data;
  const psc = await pscProvider(p, p.stand_ins);
  if (!psc) return { ok: false, code: "psc_unavailable" };
  try {
    const token = await psc.provider.exchangeCode({
      clientId: psc.clientId,
      clientSecret: psc.clientSecret,
      code: parsed.data.code,
      redirectUri: `${await requestOrigin()}/api/psc/retorno`,
      codeVerifier: p.verifier,
    });
    const certificates = await psc.provider.certificates(token.accessToken);
    const mine = certificates
      .map((c) => ({ c, facts: certificateFacts(c.pem) }))
      .find(({ facts }) => !facts.authority && facts.cpf !== null && facts.cpf === p.cpf);
    if (!mine) return { ok: false, code: "certificate_not_yours" };
    const seconds = Math.min(token.expiresIn, 7 * DAY_SECONDS);
    const sealed = await serverCustody().sealCloudSignature(
      { orgId: p.org_id, connectionId: p.connection, ownerId: claims.sub },
      { access_token: token.accessToken, alias: mine.c.alias, serial: mine.facts.serialHex },
      new Date(Date.now() + seconds * 1000 - 60_000).toISOString(),
    );
    if (sealed.kind !== "sealed") return { ok: false, code: sealed.code };
    await signatureReady({});
    return { ok: true };
  } catch (error) {
    if (error instanceof PscError) return { ok: false, code: `psc_${error.code}` };
    throw error;
  }
}

/**
 * Who manages the firm starts connecting its Google calendar (TB-055): the state kept ten minutes, Google's address,
 * or the stand-in's for a firm on its simulators (the user, 2026-12-16).
 */
export async function startGoogleCalendar(): Promise<{ ok: true; url: string } | { ok: false; code: string }> {
  const state = newState();
  const kept = await saveCalendarPending({ state });
  if (!kept.ok) return { ok: false, code: kept.code };
  const provider = calendarProvider(kept.data.standIns);
  if (!provider) return { ok: false, code: "calendar_unavailable" };
  return {
    ok: true,
    url: provider.authorizationUrl({ state, redirectUri: `${await requestOrigin()}/api/agenda/google/retorno` }),
  };
}

const saveCalendarPending = action(z.object({ state: z.string() }), async (input, { tx }) => {
  await tx`select api.calendar_pending_save(${input.state})`;
  const [row] = await tx<{ on: boolean }[]>`select api.firm_stand_ins() as on`;
  return { kept: true, standIns: row?.on === true };
});

const takeCalendarPending = action(z.object({ state: z.string().max(200) }), async (input, { tx }) => {
  const [row] = await tx<{ org: string | null; on: boolean }[]>`
    select api.calendar_pending_take(${input.state}) as org, api.firm_stand_ins() as on`;
  if (!row?.org) throw new DatabaseRefusal("calendar_return_unknown");
  return { org: row.org, standIns: row.on === true };
});

const beginCalendarConnection = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ c: { connection_id: string; org_id: string } }[]>`
    select api.begin_connection('google.calendar', null, 'Agenda Google') as c`;
  return { connectionId: row!.c.connection_id, orgId: row!.c.org_id };
});

const calendarConnected = action(
  z.object({ connection: z.uuid(), calendar: z.string().min(3).max(300) }),
  async (input, { tx }) => {
    const [row] = await tx<{ n: number }[]>`
      select api.calendar_connected(${input.connection}::uuid, ${input.calendar}, 'America/Sao_Paulo') as n`;
    return { hearings: Number(row?.n ?? 0) };
  },
);

/**
 * The return from Google (TB-055): the connection in course taken once, the code exchanged for the grant, the grant
 * sealed in the vault as the firm's connection (a vendor's token), the firm's calendar of hearings made in the account,
 * and its hearings written to it. The event names nobody of the case and invites nobody.
 */
export async function finishGoogleCalendar(input: unknown): Promise<{ ok: true } | { ok: false; code: string }> {
  const parsed = z.object({ code: z.string().min(2).max(2000), state: z.string().min(10).max(200) }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "calendar_return_unknown" };
  const pending = await takeCalendarPending({ state: parsed.data.state });
  if (!pending.ok) return { ok: false, code: pending.code };
  const provider = calendarProvider(pending.data.standIns);
  if (!provider) return { ok: false, code: "calendar_unavailable" };
  try {
    const grant = await provider.exchangeCode({
      code: parsed.data.code,
      redirectUri: `${await requestOrigin()}/api/agenda/google/retorno`,
    });
    const begun = await beginCalendarConnection({});
    if (!begun.ok) return { ok: false, code: begun.code };
    const vault = serverVault();
    if (!vault) return { ok: false, code: "vault_unavailable" };
    const sealed = await vault.seal(
      { orgId: begun.data.orgId, connectionId: begun.data.connectionId },
      { refresh_token: grant.refreshToken },
    );
    if (sealed.kind === "refused") return { ok: false, code: sealed.code };
    const calendar = await provider.createCalendar(
      { refreshToken: grant.refreshToken },
      {
        name: "Audiências do escritório",
        description: "As audiências dos processos do escritório, escritas pelo OneJur.",
        timeZone: "America/Sao_Paulo",
      },
    );
    const done = await calendarConnected({ connection: begun.data.connectionId, calendar: calendar.id });
    return done.ok ? { ok: true } : { ok: false, code: done.code };
  } catch (error) {
    if (error instanceof CalendarAuthError) return { ok: false, code: "calendar_scope" };
    if (error instanceof CalendarUnavailableError) return { ok: false, code: "calendar_unavailable" };
    throw error;
  }
}

export const decideFact = action(
  z.object({ fact: z.uuid(), how: z.enum(["confirm", "correct"]), reason: text(500) }),
  async (input, { tx }) => {
    await tx`select api.fact_decide(${input.fact}::uuid, ${input.how}, ${input.reason || null})`;
    return { fact: input.fact };
  },
);

export const reopenCase = action(z.object({ case: z.uuid() }), async (input, { tx }) => {
  await tx`select api.case_reopen(${input.case}::uuid)`;
  return { case: input.case };
});

/**
 * The court's code a lawyer types for their batch, when OneJur's browser asks it at the court's sign-in (parity TB-097;
 * custody 2): sealed with the browser's public key, bound to that batch, read once by the browser and gone within two
 * minutes. Never kept nor logged here.
 */
export async function giveBatchCode(input: unknown): Promise<{ ok: true } | { ok: false; code: string }> {
  const parsed = z
    .object({
      batch: z.uuid(),
      code: z
        .string()
        .trim()
        .regex(/^[0-9A-Za-z]{4,12}$/u),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, code: "code_invalid" };
  const claims = await currentClaims();
  if (!claims) return { ok: false, code: "no_session" };
  const place = await codePlace({ batch: parsed.data.batch });
  if (!place.ok) return { ok: false, code: place.code };
  const sealed = await serverCustody().sealBatchCode(
    { orgId: place.data.org_id, connectionId: place.data.connection_id, ownerId: claims.sub },
    parsed.data.batch,
    parsed.data.code,
  );
  return sealed.kind === "sealed" ? { ok: true } : { ok: false, code: sealed.code };
}

const codePlace = action(z.object({ batch: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ p: { org_id: string; connection_id: string } }[]>`
    select api.batch_code_place(${input.batch}::uuid) as p`;
  return row!.p;
});

export const confirmSubmission = action(z.object({ submission: z.uuid() }), async (input, { tx }) => {
  await tx`select api.submission_confirm(${input.submission}::uuid)`;
  return { submission: input.submission };
});

export const submissionNotFiled = action(z.object({ submission: z.uuid() }), async (input, { tx }) => {
  await tx`select api.submission_not_filed(${input.submission}::uuid)`;
  return { submission: input.submission };
});

/**
 * A lawyer, at aal2, asks the code that links their browser extension (parity TB-098): shown once, kept ten minutes as
 * its SHA-256 alone, and typed by them in the extension's panel.
 */
export const startExtensionLink = action(z.object({}), async (_input, { tx }) => {
  const code = mintLinkCode();
  const [row] = await tx<{ until: string }[]>`select api.extension_link_begin(${hashOf(code)}) as until`;
  return { code, until: row!.until };
});

export const endExtensionLink = action(z.object({ link: z.uuid() }), async (input, { tx }) => {
  await tx`select api.extension_link_end(${input.link}::uuid)`;
  return { link: input.link };
});

/** The extension takes its link with the code typed (parity TB-098), as app_server: who and which firm, or null. */
export async function extensionLinkTake(
  codeHash: string,
  tokenHash: string,
  label: string | null,
  version: string | null,
): Promise<{ lawyer: string; firm: string } | null> {
  const [row] = await asServer(
    (tx) =>
      tx<{ r: { lawyer: string; firm: string } | null }[]>`
        select api.extension_link_take(${codeHash}, ${tokenHash}, ${label}, ${version}) as r`,
  );
  return row?.r ?? null;
}

/** One call of a linked extension, checked by its token's SHA-256 in the database (parity TB-098 to TB-101). */
export async function extensionCall(
  tokenHash: string,
  version: string | null,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const [row] = await asServer(
    (tx) =>
      tx<{ r: Record<string, unknown> | null }[]>`
        select api.extension_call(${tokenHash}, ${version}, ${name}, ${tx.json(args as never)}::jsonb) as r`,
  );
  return row?.r ?? { error: "not_found" };
}

export const askDjenHistory = action(z.object({ lawsuit: z.uuid() }), async (input, { tx }) => {
  await tx`select api.djen_history_ask(${input.lawsuit}::uuid)`;
  return { lawsuit: input.lawsuit };
});

export const readCourseNow = action(z.object({ lawsuit: z.uuid() }), async (input, { tx }) => {
  await tx`select api.course_read_now(${input.lawsuit}::uuid)`;
  return { lawsuit: input.lawsuit };
});

export const seeMovements = action(z.object({ lawsuit: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.movements_seen(${input.lawsuit}::uuid) as n`;
  return { seen: row?.n ?? 0 };
});

export const decidePath = action(
  z.object({ path: z.uuid(), option: z.string().regex(/^[a-z_]{3,40}$/u) }),
  async (input, { tx }) => {
    await tx`select api.judgment_path_decide(${input.path}::uuid, ${input.option})`;
    return { path: input.path };
  },
);

// ---------- The courts' console, for the operator (parity TB-108, TB-109) ----------

const courtAcronym = z.string().regex(/^[A-Z]{2,8}$/u);

/** Writes a day of a court's forensic calendar; the same day, kind and label again only says who wrote it last. */
export const saveCalendarDay = operatorAction(
  z.object({
    court: courtAcronym,
    day: z.iso.date(),
    kind: z.enum(["closed", "partial", "suspended"]),
    label: text(200),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select admin.calendar_day_save(${input.court}, ${input.day}::date, ${input.kind}, ${input.label}) as id`;
    return { id: row?.id ?? null };
  },
);

/** Takes a day out of a court's forensic calendar. */
export const removeCalendarDay = operatorAction(z.object({ id: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.calendar_day_remove(${input.id}::uuid)`;
  return { id: input.id };
});

/** Says a court's calendar of a year was checked today against the court's own act, at its https address. */
export const checkCalendarYear = operatorAction(
  z.object({ court: courtAcronym, year: z.number().int(), sourceUrl: text(600), note: text(1000) }),
  async (input, { tx }) => {
    await tx`
      select admin.calendar_year_check(${input.court}, ${input.year}::int, ${input.sourceUrl}, ${input.note || null})`;
    return { court: input.court, year: input.year };
  },
);

/** Sets the ways OneJur files on a court's screen, with the court's written rule and the day it was read. */
export const saveScreenSystem = operatorAction(
  z.object({
    key: z.string().regex(/^[a-z]+-[a-z0-9]{3,6}$/u),
    ways: z.array(z.enum(["browser", "extension"])).max(2),
    ruleNote: text(2000),
    ruleReadOn: z.iso.date().nullable(),
    asksContact: z.boolean(),
  }),
  async (input, { tx }) => {
    const ways = [...new Set(input.ways)];
    await tx`
      select admin.screen_system_save(${input.key}, ${ways}::text[], ${input.ruleNote || null},
                                      ${input.ruleReadOn}::date, ${input.asksContact})`;
    return { key: input.key, ways };
  },
);

/**
 * Keeps a court's channel for machines (D53): its addresses, version, whether it is open to OneJur, homologated and
 * asks a fixed address, the court's codes (a JSON object of objects) and a note. Opening it needs an address.
 */
export const saveMachineChannel = operatorAction(
  z.object({
    court: courtAcronym,
    system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
    endpoint: z.string().trim().max(600),
    homologationEndpoint: z.string().trim().max(600),
    version: z.string().trim().max(20),
    enabled: z.boolean(),
    confirmed: z.boolean(),
    fixedIp: z.boolean(),
    codes: z.record(z.string(), z.record(z.string(), z.unknown())),
    note: text(2000),
  }),
  async (input, { tx }) => {
    await tx`
      select admin.machine_channel_save(${input.court}, ${input.system}, ${input.endpoint || null},
        ${input.homologationEndpoint || null}, ${input.version || null}, ${input.enabled}, ${input.confirmed},
        ${input.fixedIp}, ${tx.json(input.codes as never)}::jsonb, ${input.note || null})`;
    return { court: input.court, system: input.system };
  },
);

/** Retires a path OneJur learned at a system: the next filing there learns it again. */
export const retireScreenMap = operatorAction(z.object({ map: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.screen_map_retire(${input.map}::uuid)`;
  return { map: input.map };
});

/** A lawyer says what certificate they file with in a system, or removes it (parity TB-077): never the certificate. */
export const saveCertificate = action(
  z.object({
    system: z.enum(["projudi", "eproc", "pje", "esaj", "outro"]),
    kind: z.enum(["a1", "a3_token", "a3_card", "cloud"]).nullable(),
    issuer: z.string().trim().max(80),
    validUntil: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/u),
    checks: z.array(z.enum(["access", "signer", "validity", "authenticator"])).max(4),
  }),
  async (input, { tx }) => {
    await tx`select api.certificate_save(${input.system}, ${input.kind}, ${input.issuer || null},
      ${input.validUntil || null}::date, ${input.checks}::text[])`;
    return { system: input.system };
  },
);

/** A person says whether a decision is the lawsuit's judgment and, if it is, what it gave (parity TB-028). */
export const sayJudgment = action(
  z.object({
    publication: z.uuid(),
    is: z.boolean(),
    result: z.enum(["procedente", "parcial", "improcedente"]).nullable(),
  }),
  async (input, { tx }) => {
    await tx`select api.publication_judgment(${input.publication}::uuid, ${input.is}, ${input.result})`;
    return { publication: input.publication };
  },
);

/** The operator asks the X-ray of an OAB registration (parity TB-035): counts only, read by the worker. */
export const askXray = operatorAction(
  z.object({ uf: z.string().trim().max(2), number: z.string().trim().max(10), days: z.number().int().min(1).max(30) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select admin.xray_ask(${input.uf}, ${input.number}, ${input.days}) as id`;
    return { id: row!.id };
  },
);

export interface XrayCounts {
  communications: number;
  lawsuits: number;
  byCourt: Record<string, number>;
  byKind: Record<string, number>;
  byMonth: Record<string, number>;
  byClass: Record<string, number>;
}

/** An X-ray the operator asked: its state and counts. */
export const readXray = operatorAction(z.object({ id: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ x: { state: string; counts: XrayCounts | null; failure: string | null } | null }[]>`
    select admin.xray_read(${input.id}::uuid) as x`;
  return { xray: row?.x ?? null };
});
