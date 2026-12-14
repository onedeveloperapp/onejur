// OneJur's own browser on OneJur's server (parity TB-088 to TB-097; the owner of ONE, 2026-11-20, the first of the three
// ways to file): the lane `browser`, which only the browser's process takes (worker/navegador.ts), with the court's
// private keys that open a lawyer's sealed court login. A batch the lawyer approved is filed in one job: OneJur signs in
// with their login, asks them the court's code through OneJur when the court asks it, and files each lawsuit with the
// robot (robot/batch-run.ts), holding the first filing at a system it still learns at the court's own summary for the
// lawyer's word. A login just given is checked in a job of its own. Outside production every request of the browser goes
// to the stand-in court (robot/stand-in-court.ts), whose screens a planner of its own reads: a run in development never
// reaches a real court. Its log holds ids, codes and counts only.
import { measureFile } from "@onejur/documents/measure";
import type { Browser, BrowserContext } from "playwright-core";
import { runForJob } from "../../../infra/ai.ts";
import { workerCustody } from "../../../infra/custody.ts";
import { isProduction } from "../../../infra/stand-in.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import type { Handler, JobContext } from "../../../infra/worker/types.ts";
import { courtBrowser } from "../robot/browser.ts";
import type { BrowserBackend, BrowserStarted, ClaimedBatch, LoginCheck, PageHooks } from "../robot/browser-types.ts";
import type { ExtensionFile, ExtensionFiling, ExtensionSystem } from "../robot/extension-protocol.ts";
import { filingFactsOf, type FilingFacts, type ToSend } from "../robot/facts.ts";
import type { LearnedStep } from "../robot/map.ts";
import type { OneAnswer, OneApi } from "../robot/one-api.ts";
import { readPlan, screenForAi, type ScreenPlan } from "../robot/plan.ts";
import type { PlanInput } from "../robot/runner.ts";
import { standInCourtPage, standInPlan } from "../robot/stand-in-court.ts";

/** What the browser's process hands the handlers: how to start Chromium and the script every page carries. */
export interface BrowserEnv {
  launch(): Promise<Browser>;
  pageScript: string;
}

interface StartRow {
  batch_id: string;
  claim: number;
  org_id: string;
  user_id: string;
  connection_id: string | null;
  system: { key: string; name: string; host: string; entry: string | null; start_path: string; login_kind: string };
  learning: boolean;
  map: LearnedStep[] | null;
  map_id: string | null;
}

interface NextRow {
  id: string;
  claim: number;
  learning: boolean;
  confirmed: boolean;
  case_seq: number | null;
  client: string;
  to_send: ToSend;
}

const ok = <T>(value: T): OneAnswer<T> => ({ ok: true, value });
const refused = <T>(error: string): OneAnswer<T> => ({ ok: false, error });
const STORE = "store:";

/** The stand-in court's numbers: one per receipt it gives in this process. */
let standInSequence = Math.floor(Date.now() / 1000) % 9_000_000;

/** Outside production, every request of the browser is answered by the stand-in court, whatever host it asked. */
async function standInRoutes(context: BrowserContext): Promise<void> {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const answer = standInCourtPage(request.method(), new URL(request.url()), request.postData(), () => {
      standInSequence += 1;
      return standInSequence;
    });
    if ("redirect" in answer) {
      const to = JSON.stringify(new URL(answer.redirect, request.url()).toString());
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!doctype html><html><body><script>location.replace(${to})</script></body></html>`,
      });
      return;
    }
    await route.fulfill({ status: answer.status, contentType: "text/html; charset=utf-8", body: answer.html });
  });
}

/** A file the browser kept (the summary held, the court's receipt): reserved, written, measured. */
async function keepFile(
  ctx: JobContext,
  submission: string,
  claim: number,
  purpose: "filing_screen" | "filing_receipt",
  bytes: Uint8Array | null,
): Promise<string | null> {
  if (!bytes || bytes.byteLength === 0) return null;
  const mime = purpose === "filing_screen" ? "image/png" : "application/pdf";
  const name = purpose === "filing_screen" ? "resumo-do-tribunal.png" : "recibo-do-tribunal.pdf";
  const [spot] = await ctx.sql<{ file_id: string; path: string }[]>`
    select * from worker.screen_file_reserve(${submission}::uuid, ${claim}, ${purpose}, ${mime}, ${bytes.byteLength},
      ${name})`;
  if (!spot) return null;
  const wrote = await objectReader().write(spot.path, bytes, mime, ctx.signal);
  if (!wrote.ok) throw storeFailure(wrote.code);
  const m = await measureFile(bytes);
  await ctx.sql`select worker.file_measured(${spot.file_id}::uuid, ${m.sha256}, ${m.bytes}, ${m.detectedMime}, ${m.pages})`;
  return spot.file_id;
}

/** The bytes of a file of the package, read from the store where the browser runs. */
async function readStored(url: string, signal: AbortSignal): Promise<Uint8Array | null> {
  if (!url.startsWith(STORE)) return null;
  const rest = url.slice(STORE.length);
  const cut = rest.indexOf(":");
  const read = await objectReader(rest.slice(0, cut)).read(rest.slice(cut + 1), signal);
  return read.ok ? read.bytes : null;
}

type SentItem = ToSend["items"][number] & { bucket: string; mime: string };

const filesOf = (sent: ToSend): ExtensionFile[] =>
  (sent.items as SentItem[]).map((item) =>
    item.signed_storage_path
      ? {
          position: item.position,
          name: `${item.name}.p7s`,
          type: "application/pkcs7-mime",
          url: `${STORE}${item.bucket}:${item.signed_storage_path}`,
        }
      : {
          position: item.position,
          name: item.name,
          type: item.mime,
          url: `${STORE}${item.bucket}:${item.storage_path}`,
        },
  );

/** What a screen asks, read by the stand-in court's own planner outside production, and by the AI in production. */
async function planOf(ctx: JobContext, orgId: string, filing: string, input: PlanInput): Promise<ScreenPlan | null> {
  if (!isProduction()) return standInPlan(input);
  const result = await runForJob(ctx, {
    orgId,
    task: "protocolo.tela",
    input: { envio: filing, sistema: input.sistema },
    messages: [{ role: "user", content: JSON.stringify({ ...input, tela: screenForAi(input.tela) }) }],
    subjectType: "submission",
    subjectId: filing,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") return null;
  return readPlan(result.output);
}

/** OneJur's calls for the run of a batch, straight to the database, as the extension makes them over HTTP. */
function apiOf(ctx: JobContext, start: StartRow, hooks: PageHooks): OneApi {
  const { sql } = ctx;
  const facts = new Map<string, { facts: FilingFacts; learning: boolean }>();
  const system = start.system.key;
  const one = async <T>(query: Promise<T[]>): Promise<T | undefined> => (await query)[0];
  return {
    link: async () => refused("not_available"),
    situation: async () => refused("not_available"),
    start: async () => refused("not_available"),
    confirm: async () => refused("not_available"),
    next: async (batchId, claim) => {
      const row = await one(
        sql<{ n: NextRow | null }[]>`select worker.screen_batch_next(${batchId}::uuid, ${claim}) as n`,
      );
      const n = row?.n;
      if (!n) return ok({ filing: null });
      const filingFacts = filingFactsOf(n.to_send, null, {
        freeJustice: null,
        injunction: null,
        today: new Date().toISOString().slice(0, 10),
      });
      facts.set(n.id, { facts: filingFacts, learning: n.learning });
      const filing: ExtensionFiling = {
        id: n.id,
        claim: n.claim,
        learning: n.learning,
        confirmed: n.confirmed,
        caseSeq: n.case_seq,
        client: n.client,
        facts: filingFacts,
        files: filesOf(n.to_send),
      };
      return ok({ filing });
    },
    keep: async (batchId, claim) => {
      const row = await one(sql<{ k: boolean }[]>`select worker.screen_batch_keep(${batchId}::uuid, ${claim}) as k`);
      return ok({ held: row?.k === true });
    },
    finish: async (batchId, claim, error) => {
      const row = await one(
        sql<{ c: string }[]>`select worker.screen_batch_finish(${batchId}::uuid, ${claim}, ${error}) as c`,
      );
      return ok({ code: row?.c ?? "not_working" });
    },
    plan: async (filingId, _claim, screen, done, path) => {
      const known = facts.get(filingId);
      if (!known) return refused("not_working");
      const input: PlanInput = {
        sistema: system,
        aprendendo: known.learning,
        fatos: known.facts.fatos,
        partes: known.facts.partes,
        arquivos: known.facts.arquivos,
        tela: screen,
        feito: done ?? [],
        percurso: path ?? [],
      };
      return ok({ plan: await planOf(ctx, start.org_id, filingId, input) });
    },
    hold: async (filingId, claim) => {
      const picture = await hooks.screenshot().catch(() => null);
      const file = await keepFile(ctx, filingId, claim, "filing_screen", picture);
      const row = await one(
        sql<{ r: { ok: boolean; code: string } }[]>`
          select worker.screen_submission_hold(${filingId}::uuid, ${claim}, ${file}::uuid) as r`,
      );
      return row?.r.ok ? ok({ code: row.r.code }) : refused(row?.r.code ?? "not_working");
    },
    state: async (filingId) => {
      const row = await one(
        sql<{ s: { status: string; confirmed: boolean; batch: string } | null }[]>`
          select worker.screen_submission_state(${filingId}::uuid) as s`,
      );
      return row?.s ? ok(row.s) : refused("not_found");
    },
    sending: async (filingId, claim) => {
      const row = await one(
        sql<{ r: { ok: boolean; code: string } }[]>`
          select worker.screen_submission_sending(${filingId}::uuid, ${claim}) as r`,
      );
      return ok({ going: row?.r.ok === true, code: row?.r.code ?? "not_working" });
    },
    atCourt: async (filingId, claim) => {
      const row = await one(
        sql<{ r: { ok: boolean; code: string } }[]>`
          select worker.screen_submission_at_court(${filingId}::uuid, ${claim}) as r`,
      );
      return row?.r.ok ? ok({ code: row.r.code }) : refused(row?.r.code ?? "not_working");
    },
    path: async (filingId, claim, steps) => {
      const row = await one(
        sql<{ s: boolean }[]>`
          select worker.screen_path_save(${filingId}::uuid, ${claim}, ${sql.json(steps as never)}::jsonb) as s`,
      );
      return ok({ saved: row?.s === true });
    },
    result: async (filingId, claim, outcome) => {
      const pdf = outcome.outcome === "filed" ? await hooks.receipt().catch(() => null) : null;
      const file = await keepFile(ctx, filingId, claim, "filing_receipt", pdf);
      const row = await one(
        sql<{ c: string }[]>`
          select worker.screen_submission_result(${filingId}::uuid, ${claim}, ${outcome.outcome},
            ${outcome.number ?? null}, ${file}::uuid, null) as c`,
      );
      return ok({ code: row?.c ?? "not_working" });
    },
  };
}

const loginKindOf = (kind: string): "password_app" | "password_email" =>
  kind === "password_email" ? "password_email" : "password_app";

/** The backend of one job: the batch of the job, or the login of the job, and nothing else. */
function backendOf(ctx: JobContext, job: { batch?: string; check?: string }): BrowserBackend {
  const { sql, log } = ctx;
  const custody = workerCustody(sql, true);
  let start: StartRow | null = null;
  let use: { place: { orgId: string; connectionId: string }; id: string } | null = null;
  let claimed = false;
  let checked = false;

  return {
    claimCheck: async (): Promise<LoginCheck | null> => {
      if (!job.check || checked) return null;
      checked = true;
      const [row] = await sql<{ t: { org_id: string; connection_id: string; system: StartRow["system"] } | null }[]>`
        select worker.login_check_target(${job.check}::uuid) as t`;
      const t = row?.t;
      if (!t) return null;
      const place = { orgId: t.org_id, connectionId: t.connection_id };
      const opened = await custody.openCourtLogin(place, { purpose: "login.check" });
      if (opened.kind !== "opened") {
        log("login_check_refused", { connection: t.connection_id, code: opened.code });
        return null;
      }
      use = { place, id: opened.useId };
      const payload = opened.payload as { login?: string; password?: string };
      return {
        orgId: t.org_id,
        connectionId: t.connection_id,
        system: { key: t.system.key, host: t.system.host, startPath: t.system.start_path },
        login: payload.login ?? "",
        senha: payload.password ?? "",
      };
    },
    checked: async (check, outcome) => {
      await sql`select worker.login_checked(${check.connectionId}::uuid, ${outcome})`;
      if (use && job.check) await custody.finish(use.place, use.id, { ok: outcome === "verified" });
    },
    claimBatch: async (): Promise<ClaimedBatch | null> => {
      if (!job.batch || claimed) return null;
      claimed = true;
      const [row] = await sql<{ s: StartRow | null }[]>`
        select worker.screen_batch_start(${job.batch}::uuid, 'browser') as s`;
      start = row?.s ?? null;
      if (!start) return null;
      return {
        batchId: start.batch_id,
        claim: start.claim,
        orgId: start.org_id,
        personId: start.user_id,
        system: {
          key: start.system.key,
          name: start.system.name,
          host: start.system.host,
          startPath: start.system.start_path,
          loginKind: loginKindOf(start.system.login_kind),
        },
        learning: start.learning,
      };
    },
    started: async (): Promise<BrowserStarted | null> => {
      if (!start) return null;
      const system: ExtensionSystem = {
        key: start.system.key,
        name: start.system.name,
        host: start.system.host,
        entry: start.system.entry,
      };
      return { claim: start.claim, system, learning: start.learning, map: start.map, mapId: start.map_id };
    },
    openLogin: async (batch) => {
      if (!start?.connection_id) return { ok: false, code: "court_login_missing" };
      const place = { orgId: batch.orgId, connectionId: start.connection_id };
      const opened = await custody.openCourtLogin(place, { purpose: "filing.batch", subjectId: batch.batchId });
      if (opened.kind !== "opened") return { ok: false, code: opened.code };
      use = { place, id: opened.useId };
      const payload = opened.payload as { login?: string; password?: string };
      return { ok: true, connectionId: start.connection_id, login: payload.login ?? "", senha: payload.password ?? "" };
    },
    askCode: async (batch, kind) => {
      const [row] = await sql<{ a: boolean }[]>`
        select worker.screen_batch_code_ask(${batch.batchId}::uuid, ${batch.claim}, ${kind}) as a`;
      return row?.a === true;
    },
    takeCode: async (batch) => {
      if (!start?.connection_id) return { kind: "gone" };
      const code = await custody.takeBatchCode(
        { orgId: batch.orgId, connectionId: start.connection_id },
        batch.batchId,
      );
      if (code) {
        await sql`select worker.screen_batch_code_taken(${batch.batchId}::uuid, ${batch.claim})`;
        return { kind: "code", code };
      }
      const [row] = await sql<{ s: { batch_status: string | null } | null }[]>`
        select worker.screen_batch_status(${batch.batchId}::uuid, ${batch.claim}) as s`;
      return row?.s?.batch_status === "awaiting_code" || row?.s?.batch_status === "running"
        ? { kind: "none" }
        : { kind: "gone" };
    },
    batchStatus: async (batchId) => {
      const [row] = await sql<{ s: { batch_status: string | null } | null }[]>`
        select worker.screen_batch_status(${batchId}::uuid, ${start?.claim ?? 0}) as s`;
      return row?.s?.batch_status ?? null;
    },
    touch: async (batch) => {
      await sql`select worker.screen_batch_keep(${batch.batchId}::uuid, ${batch.claim})`;
    },
    finish: async (batch, error) => {
      await sql`select worker.screen_batch_finish(${batch.batchId}::uuid, ${batch.claim}, ${error})`;
      if (use) await custody.finish(use.place, use.id, { ok: !error, errorCode: error ?? undefined });
      use = null;
    },
    api: (_batch, _started, hooks) => {
      if (!start) throw new Error("batch_not_started");
      return apiOf(ctx, start, hooks);
    },
    beat: async () => undefined,
  };
}

/** One job of the lane: a batch or a login, run by a browser of its own that is closed at the end. */
async function runBrowserJob(ctx: JobContext, env: BrowserEnv, job: { batch?: string; check?: string }): Promise<void> {
  const worker = courtBrowser({
    backend: backendOf(ctx, job),
    launch: env.launch,
    pageScript: env.pageScript,
    log: ctx.log,
    commit: process.env.COMMIT ?? "local",
    prepare: isProduction() ? undefined : standInRoutes,
    fetchFile: (url) => readStored(url, ctx.signal),
  });
  const stop = () => worker.stop();
  ctx.signal.addEventListener("abort", stop, { once: true });
  try {
    await worker.turn();
  } finally {
    ctx.signal.removeEventListener("abort", stop);
    await worker.close();
  }
}

/** The handlers of the lane `browser`, in the browser's process alone. */
export function browserHandlers(env: BrowserEnv): Record<string, Handler> {
  return {
    "filing.browser_batch": async (ctx) => runBrowserJob(ctx, env, { batch: ctx.job.key }),
    "filing.login_check": async (ctx) => runBrowserJob(ctx, env, { check: ctx.job.key }),
  };
}
