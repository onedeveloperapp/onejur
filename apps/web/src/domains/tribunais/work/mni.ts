// A batch filed through the court's own channel, the MNI (the owner, 2026-12-15, D53; parity TB-078, TB-079), in the
// lane `browser`, since only OneJur's browser process holds the court's private keys that open the firm's credential
// (the court's id and password, or the firm's e-CNPJ A1). Each lawsuit of the batch is made into the MNI's filing
// (mni-filing.ts), marked as going before it is sent, so one that may have reached the court is never sent again by
// itself, and what the court answered is kept (worker.mni_submission_result). A court that could not be reached hands
// the batch back for the job's next try, and stops it at the last. A firm on the real vendors files at the court's
// production, as in production, outside it too (the user, 2026-12-16: a real firm's batch, approved by its lawyer, goes
// where it is filed); a firm on its simulators files at the court's homologation, or at the stand-in court
// (MNI_SIMULATOR, or no homologation known), and never reaches a court's production. Its log holds ids, codes and
// counts only.
import type { FilingChannel, FilingOutcome } from "@onejur/courts/types";
import { readAttachedCms } from "@onejur/documents/cms";
import { browserMni } from "../../../infra/custody.ts";
import { mniChannel, standInChannel } from "../../../infra/mni.ts";
import { firmSimulated, onStandIns, standIn } from "../../../infra/stand-in.ts";
import type { JobContext } from "../../../infra/worker/types.ts";
import type { ToSend } from "../robot/facts.ts";
import { keepFile, readStored, STORE, type SentItem } from "./court-files.ts";
import { kinds } from "./kinds.ts";
import { mniFilingOf, type MniFile } from "./mni-filing.ts";

interface MniStart {
  batch_id: string;
  claim: number;
  org_id: string;
  user_id: string;
  connection_id: string;
  court: string;
  system: string;
  version: string | null;
  endpoint: string | null;
  homologation_endpoint: string | null;
  codes: unknown;
}

interface MniNext {
  id: string;
  claim: number;
  to_send: ToSend;
}

/** The seconds left on the job's reservation below which no new lawsuit is sent: one answer's wait, and some. */
const LEASE_MARGIN_MS = 180_000;
const MAX_ATTEMPTS = kinds.find((kind) => kind.kind === "filing.mni_batch")?.maxAttempts ?? 1;

/**
 * Where the filing goes: the court's production for a firm on the real vendors; its homologation or the stand-in for a
 * firm on its simulators (`simulated`, its switch as firmSimulated reads it), never in production.
 */
export function mniTarget(
  start: Pick<MniStart, "endpoint" | "homologation_endpoint">,
  simulated: boolean,
): { kind: "court"; endpoint: string } | { kind: "stand_in" } | { kind: "closed" } {
  if (!onStandIns(simulated)) return start.endpoint ? { kind: "court", endpoint: start.endpoint } : { kind: "closed" };
  if (standIn("MNI_SIMULATOR") || !start.homologation_endpoint) return { kind: "stand_in" };
  return { kind: "court", endpoint: start.homologation_endpoint };
}

/** The package's files as the MNI carries them: each PDF, and a signed one opened from its `.p7s`. Null when one is missing. */
async function filesOf(sent: ToSend, signal: AbortSignal, now: Date): Promise<MniFile[] | null> {
  const files: MniFile[] = [];
  for (const item of sent.items as SentItem[]) {
    const signedPath = item.signed_storage_path;
    const bytes = await readStored(`${STORE}${item.bucket}:${signedPath ?? item.storage_path}`, signal);
    if (!bytes) return null;
    if (!signedPath) {
      files.push({ position: item.position, pdf: bytes, signature: null });
      continue;
    }
    const opened = await readAttachedCms(bytes).catch(() => null);
    if (!opened?.signed || !opened.signerCertificatePem) return null;
    files.push({
      position: item.position,
      pdf: opened.content,
      signature: { cms: bytes, certificatePem: opened.signerCertificatePem, signedAt: now },
    });
  }
  return files;
}

/** The court's receipt kept as OneJur's: a receipt it could not keep is logged, never a reason to lose the filing. */
async function receiptOf(ctx: JobContext, next: MniNext, outcome: FilingOutcome): Promise<string | null> {
  if (outcome.kind !== "filed" || !outcome.receipt) return null;
  try {
    return await keepFile(ctx, next.id, next.claim, "filing_receipt", outcome.receipt);
  } catch (error) {
    ctx.log("mni_receipt_not_kept", { submission: next.id, error: error instanceof Error ? error.name : "unknown" });
    return null;
  }
}

/** The job `filing.mni_batch`: one batch, under a new number, through the court's channel. */
export async function mniBatch(ctx: JobContext): Promise<void> {
  const { sql, log, job } = ctx;
  const [row] = await sql<{ s: MniStart | null }[]>`select worker.mni_batch_start(${job.key}::uuid) as s`;
  const start = row?.s;
  if (!start) return;
  const batch = start.batch_id;
  const finish = async (error: string | null) => {
    const [done] = await sql<{ c: string }[]>`
      select worker.screen_batch_finish(${batch}::uuid, ${start.claim}, ${error}) as c`;
    return done?.c ?? "not_working";
  };

  const target = mniTarget(start, await firmSimulated(sql, start.org_id));
  if (target.kind === "closed") {
    await finish("channel_closed");
    log("mni_batch_stopped", { batch, code: "channel_closed" });
    return;
  }
  const place = { orgId: start.org_id, connectionId: start.connection_id };
  const door = browserMni(sql);
  const opened = await door.open(place, batch);
  if (opened.kind !== "opened") {
    await finish(opened.code === "expired" ? "mni_credential_expired" : "mni_credential_refused");
    log("mni_batch_stopped", { batch, code: opened.code });
    return;
  }
  const channel: FilingChannel =
    target.kind === "court" ? mniChannel(target.endpoint, opened.credential) : standInChannel();

  let filed = 0;
  let error: string | null = null;
  let unreachable = false;
  let stopped = false;
  try {
    for (;;) {
      if (ctx.signal.aborted || job.locked_until.getTime() - Date.now() < LEASE_MARGIN_MS) {
        error = "lease_ending";
        break;
      }
      const [read] = await sql<
        { n: MniNext | null }[]
      >`select worker.screen_batch_next(${batch}::uuid, ${start.claim}) as n`;
      const next = read?.n;
      if (!next) break;
      const now = new Date();
      const files = await filesOf(next.to_send, ctx.signal, now);
      if (!files) {
        error = "package_unreadable";
        log("mni_filing_blocked", { batch, submission: next.id, reason: error });
        break;
      }
      const made = mniFilingOf(next.to_send, start.codes, files, now);
      if (!made.ok) {
        error = made.reason;
        log("mni_filing_blocked", { batch, submission: next.id, reason: made.reason, problems: made.problems });
        break;
      }
      const [going] = await sql<{ r: { ok: boolean; code: string } }[]>`
        select worker.screen_submission_sending(${next.id}::uuid, ${next.claim}) as r`;
      if (!going?.r.ok) {
        log("mni_filing_let_go", { batch, submission: next.id, code: going?.r.code ?? "not_working" });
        if (going?.r.code === "not_working" || going?.r.code === "batch_not_running") break;
        continue;
      }
      const outcome = await channel.fileLawsuit(made.filing);
      const receipt = await receiptOf(ctx, next, outcome);
      const [result] = await sql<{ c: string }[]>`
        select worker.mni_submission_result(${next.id}::uuid, ${next.claim}, ${outcome.kind},
          ${outcome.kind === "filed" ? outcome.caseNumber : null},
          ${outcome.kind === "filed" || outcome.kind === "refused" ? outcome.protocol : null}, ${receipt}::uuid,
          ${outcome.kind === "filed" || outcome.kind === "refused" ? outcome.message : null}) as c`;
      log("mni_filing_result", {
        batch,
        submission: next.id,
        outcome: outcome.kind,
        code: result?.c ?? "not_working",
        reason: outcome.kind === "unavailable" || outcome.kind === "unknown" ? outcome.reason : undefined,
      });
      if (outcome.kind === "filed") filed += 1;
      if (outcome.kind === "unavailable") {
        unreachable = true;
        break;
      }
      if (outcome.kind === "unknown") {
        stopped = true;
        break;
      }
    }
  } finally {
    const failure = error ?? (unreachable ? "court_unavailable" : stopped ? "filing_unknown" : null);
    await door.finish(place, opened.useId, failure === null, filed, failure);
  }

  if (unreachable) {
    // The batch went back to approved with the lawsuit not sent; the next try takes it again, and the last stops it.
    if (job.attempts < MAX_ATTEMPTS) throw new Error("mni_court_unavailable");
    await finish("court_unavailable");
    log("mni_batch_stopped", { batch, code: "court_unavailable", filed });
    return;
  }
  if (error === "lease_ending") {
    // The batch stays as it is; the next try takes it under a new number once its runner has been quiet.
    throw new Error("mni_lease_ending");
  }
  const code = stopped ? "stopped" : await finish(error);
  log("mni_batch_ended", { batch, code, filed });
}
