import { SCRIPT_TASK, scriptOf } from "@onejur/rules/area-script";
import { PERSONALITY_TASK, personalityOutputOf } from "@onejur/rules/personality";
import { runForJob } from "../../../infra/ai.ts";
import { readSiteText } from "../../../infra/site-text.ts";
import { workerVault } from "../../../infra/vault.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";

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

  "core.connection_expire":
    async ({ job }) =>
    async (tx) => {
      await tx`select worker.connection_expire(${job.key})`;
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

  // The script of one of the firm's own areas (ID-036): the area, the firm, its approved profile, the script before it
  // and the words asked; the firm's lawsuits of the area join with the publications (F5) and the documents it sends
  // with their upload. The answer is kept only in the shape the rules give it (scriptOf), which the database checks
  // again with the rules for everybody. A failure another try could fix tries again while the job has tries;
  // otherwise the writing fails with its code, and the step offers to ask again.
  "core.area_script": async (ctx) => {
    const area = ctx.job.key;
    const [row] = await ctx.sql<{ t: AreaScriptTarget | null }[]>`select worker.area_script_target(${area}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const told = {
      area: target.area,
      escritorio: target.firm,
      perfil: target.profile,
      processos: [],
      documentos: [],
      roteiro_anterior: target.change ? (target.current?.script ?? null) : null,
      pedido_de_mudanca: target.change,
    };
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: SCRIPT_TASK,
      // The model reads what the firm told; the hash also takes the job, so a script asked again is written again.
      input: { ...told, pedido: ctx.job.id },
      messages: [{ role: "user", content: JSON.stringify(told) }],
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

interface AreaScriptTarget {
  org_id: string;
  area_id: string;
  asked_by: string | null;
  change: string | null;
  area: Record<string, unknown>;
  firm: Record<string, unknown>;
  profile: unknown;
  current: { script: unknown; status: string; version: number } | null;
}

interface PersonalityTarget {
  org_id: string;
  asked_by: string | null;
  change: string | null;
  firm: Record<string, unknown>;
  current: { profile: unknown; status: string } | null;
  site: string | null;
}
