// The calls of the lawyer's linked extension (parity TB-098 to TB-101; the owner of ONE, 2026-11-20, the second of the
// three ways to file): OneJur fills and sends, in the lawyer's own session of the court, the batch they approved, with
// the same robot and the same doors as OneJur's browser. Each call carries the token the extension took when the lawyer
// linked it, which the database checks by its SHA-256 (api.extension_call); linking takes the code OneJur showed them.
// A court's screen is read by the worker (filing.screen_plan) and the call waits for its answer. What each call sends
// and answers is robot/extension-protocol.ts and robot/one-api.ts.
import { isProduction } from "../../infra/stand-in.ts";
import { extensionCall, extensionLinkTake } from "./commands.ts";
import { hashOf, mintToken } from "./extension-tokens.ts";
import { objectStore } from "../../infra/storage.ts";
import {
  EXTENSION_VERSION_HEADER,
  extensionLeast,
  type ExtensionFile,
  type ExtensionFiling,
  linkCodeOf,
  readDone,
  readPath,
  readScreen,
  readSteps,
  REFUSAL_STATUS,
  TOKEN_PATTERN,
  versionBelow,
  WIDE_EXTENSION,
} from "./robot/extension-protocol.ts";
import { filingFactsOf, type ToSend } from "./robot/facts.ts";
import { standInCourtPage } from "./robot/stand-in-court.ts";

export type ExtensionAnswer = { status: number; body: Record<string, unknown> };

/** How long a file's link handed to the extension lasts: enough to attach it, never to pass it on. */
const FILE_LINK_SECONDS = 15 * 60;
/** How long a call waits for the worker's reading of a court's screen. */
const PLAN_WAIT_MS = 50_000;

const ok = (body: Record<string, unknown>): ExtensionAnswer => ({ status: 200, body: { ok: true, ...body } });
const refused = (error: string): ExtensionAnswer => ({
  status: REFUSAL_STATUS[error] ?? 409,
  body: { ok: false, error },
});

type Call = (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;

function callerOf(token: string, version: string | null): Call {
  const tokenHash = hashOf(token);
  return (name, args) => extensionCall(tokenHash, version, name, args);
}

type ItemRow = ToSend["items"][number] & { bucket: string; mime: string };

async function filesOf(sent: ToSend): Promise<ExtensionFile[] | null> {
  const files: ExtensionFile[] = [];
  for (const item of sent.items as ItemRow[]) {
    const path = item.signed_storage_path ?? item.storage_path;
    const name = item.signed_storage_path ? `${item.name}.p7s` : item.name;
    const signed = await objectStore(item.bucket).signDownload(path, FILE_LINK_SECONDS, name);
    if (!signed.ok) return null;
    files.push({
      position: item.position,
      name,
      type: item.signed_storage_path ? "application/pkcs7-mime" : item.mime,
      url: signed.url,
    });
  }
  return files;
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

const num = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) ? value : -1);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

type Listed = { id?: unknown; system?: { host?: unknown } | null };
const hostsOf = (batches: unknown): string[] =>
  (Array.isArray(batches) ? (batches as Listed[]) : []).map((batch) =>
    typeof batch.system?.host === "string" ? batch.system.host : "",
  );

/**
 * The situation an extension reads, with the least version its batches ask (2026-12-18: an extension before 0.9.0 acts
 * only on the hosts it named, and a system OneJur registered by itself is on another): one below it gets no batch, and
 * its panel says how to update it.
 */
function reaching(situation: Record<string, unknown>, version: string | null): Record<string, unknown> {
  const least = extensionLeast(hostsOf(situation.batches));
  if (!least || !versionBelow(version, least)) return situation;
  return { ...situation, batches: [], lookups: [], outdated: true, minimum: least };
}

/** Whether the batch about to start asks a newer extension than this one (a panel opened before the situation said). */
async function below(call: Call, batch: string, version: string | null): Promise<boolean> {
  if (!versionBelow(version, WIDE_EXTENSION)) return false;
  const situation = await call("situation", {});
  const listed = (Array.isArray(situation.batches) ? (situation.batches as Listed[]) : []).filter(
    (b) => b.id === batch,
  );
  const least = extensionLeast(hostsOf(listed));
  return least !== null && versionBelow(version, least);
}

/** One call of the extension: its path under /api/extensao/v1, its method, its token, its version and its body. */
export async function handleExtensionCall(input: {
  method: "GET" | "POST";
  path: string[];
  authorization: string | null;
  version: string | null;
  body: Record<string, unknown> | null;
}): Promise<ExtensionAnswer> {
  const { method, path, body } = input;
  const version = input.version && /^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$/u.test(input.version) ? input.version : null;
  if (body === null && method === "POST") return refused("invalid_body");
  const args = body ?? {};

  if (method === "POST" && path.length === 1 && path[0] === "vincular") {
    const code = linkCodeOf(args.code);
    if (!code) return refused("invalid_code");
    const token = mintToken();
    const label = typeof args.label === "string" ? args.label.slice(0, 80) : null;
    const taken = await extensionLinkTake(hashOf(code), hashOf(token), label, version);
    if (!taken) return refused("invalid_code");
    return ok({ token, lawyer: taken.lawyer, firm: taken.firm });
  }

  const bearer = /^Bearer (.+)$/u.exec(input.authorization ?? "")?.[1] ?? null;
  if (!bearer) return refused("missing_token");
  if (!TOKEN_PATTERN.test(bearer)) return refused("invalid_token");
  const call = callerOf(bearer, version);
  const answer = (r: Record<string, unknown>, shape: (r: Record<string, unknown>) => Record<string, unknown>) =>
    typeof r.error === "string" ? refused(r.error) : ok(shape(r));

  if (method === "GET" && path.length === 1 && path[0] === "situacao") {
    return answer(await call("situation", {}), (r) => reaching(r, version));
  }
  const [kind, id, act] = path;
  if (method !== "POST" || path.length !== 3 || !id || !UUID.test(id)) return refused("not_found");
  const claim = num(args.claim);

  if (kind === "lotes") {
    switch (act) {
      case "iniciar":
        if (await below(call, id, version)) return refused("extension_outdated");
        return answer(await call("start", { batch: id }), (r) => ({
          claim: r.claim,
          system: r.system,
          learning: r.learning,
          map: r.map ?? null,
        }));
      case "proximo": {
        const r = await call("next", { batch: id, claim });
        if (typeof r.error === "string") return refused(r.error);
        const n = r.next as NextRow | null;
        if (!n) return ok({ filing: null });
        const files = await filesOf(n.to_send);
        if (!files) return refused("unavailable");
        const filing: ExtensionFiling = {
          id: n.id,
          claim: n.claim,
          learning: n.learning,
          confirmed: n.confirmed,
          caseSeq: n.case_seq,
          client: n.client,
          facts: filingFactsOf(n.to_send, null, {
            freeJustice: null,
            injunction: null,
            today: new Date().toISOString().slice(0, 10),
          }),
          files,
        };
        return ok({ filing });
      }
      case "manter":
        return answer(await call("keep", { batch: id, claim }), (r) => ({ held: r.held === true }));
      case "fim": {
        const error = typeof args.error === "string" && /^[a-z_]{2,40}$/u.test(args.error) ? args.error : null;
        return answer(await call("finish", { batch: id, claim, error }), (r) => ({ code: r.code }));
      }
      default:
        return refused("not_found");
    }
  }
  if (kind === "envios") {
    switch (act) {
      case "tela": {
        const screen = readScreen(args.screen);
        if (!screen) return refused("invalid_screen");
        const asked = await call("plan_ask", {
          submission: id,
          claim,
          screen,
          done: readDone(args.done),
          path: readPath(args.path),
        });
        if (typeof asked.error === "string") return refused(asked.error);
        const until = Date.now() + PLAN_WAIT_MS;
        while (Date.now() < until) {
          await new Promise((r) => setTimeout(r, 600));
          const read = await call("plan_read", { submission: id, plan: asked.plan_id });
          if (read.status === "done") return ok({ plan: read.plan ?? null });
          if (read.status === "failed") return ok({ plan: null });
        }
        return refused("unavailable");
      }
      case "segurar":
        return answer(await call("hold", { submission: id, claim }), (r) => ({ code: r.code }));
      case "confirmar":
        return answer(await call("confirm", { submission: id }), (r) => ({ code: r.code }));
      case "estado":
        return answer(await call("state", { submission: id }), (r) => r);
      case "enviando":
        return answer(await call("sending", { submission: id, claim }), (r) => ({
          going: r.ok === true,
          code: r.code,
        }));
      case "tribunal":
        return answer(await call("at_court", { submission: id, claim }), (r) =>
          r.ok === true ? { code: r.code } : { code: r.code },
        );
      case "caminho": {
        const steps = readSteps(args.steps);
        if (!steps) return refused("invalid_steps");
        return answer(await call("path", { submission: id, claim, steps }), (r) => ({ saved: r.saved === true }));
      }
      case "resultado": {
        const outcome = args.outcome === "filed" ? "filed" : "unknown";
        const number = typeof args.number === "string" ? args.number.slice(0, 30) : null;
        return answer(await call("result", { submission: id, claim, outcome, number }), (r) => ({ code: r.code }));
      }
      default:
        return refused("not_found");
    }
  }
  return refused("not_found");
}

export { EXTENSION_VERSION_HEADER };

let standInSequence = Math.floor(Date.now() / 1000) % 9_000_000;

/** The stand-in court's answer for the app's own pages, outside production only; null in production. */
export function standInCourtAnswer(method: string, url: URL, body: string | null, base: string) {
  if (isProduction()) return null;
  return standInCourtPage(method, url, body, () => (standInSequence += 1), base);
}
