// The commands of the AI domain (docs/PLANO.md 4.3): who decides for the firm changes how OneJur takes a decision; the
// operator prepares, publishes, withdraws and discards a module's versions, and in the console of AI sets a task's
// ceiling, holds or releases a decision for every firm, and writes the exchange rate and a model's price. The
// database checks again who may.
import { READINGS } from "@onejur/rules/reading";
import { z } from "zod";
import { action, operatorAction } from "../../infra/action.ts";
import { EFFORTS } from "./ai-task.ts";
import { AUTONOMY_MODES } from "./rules.ts";

/** How OneJur takes one decision in the firm, from now on. */
/**
 * A person decides an answer of the AI that waited for them (TR-047): approved as it came or corrected, rejected with
 * the reason, or returned with what to change. The database checks the function and the second factor.
 */
export const decideApproval = action(
  z.object({
    approval: z.uuid(),
    verdict: z.enum(["approved", "rejected", "returned"]),
    output: z.record(z.string(), z.unknown()).nullable(),
    note: z.string().trim().max(2000).nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: string }[]>`
      select api.decide_approval(${input.approval}::uuid, ${input.verdict},
        ${input.output ? tx.json(input.output as never) : null}::jsonb, ${input.note}) as r`;
    return { outcome: row?.r ?? "decided" };
  },
);

export const setAutonomy = action(
  z.object({
    decision: z.string().regex(/^[a-z][a-z_]{2,40}$/u),
    mode: z.enum(AUTONOMY_MODES),
    samplePercent: z.number().int().min(1).max(100).nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: "changed" | "unchanged" }[]>`
      select api.set_autonomy(${input.decision}, ${input.mode}, ${input.samplePercent}) as r`;
    return { changed: row?.r === "changed" };
  },
);

/**
 * A person asks OneJur to read a file of their firm for a form (parity IA-064): the reading runs in the worker while
 * they wait, and the form reads it by its id. The same file and kind answers the reading already asked.
 */
export const requestReading = action(
  z.object({ fileId: z.uuid(), reading: z.enum(READINGS) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select api.read_document(${input.fileId}, ${input.reading}) as id`;
    return { reading: row?.id ?? null };
  },
);

// ---------- The versions of a module, for the operator (parity IA-025, IA-030, IA-031) ----------

const moduleKey = z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u);

/** Prepares the next version of a module with what is in force now; a draft there was is replaced. */
export const draftModuleVersion = operatorAction(
  z.object({ module: moduleKey, note: z.string().max(1000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ version: number }[]>`
      select admin.draft_module_version(${input.module}, ${input.note}) as version`;
    return { version: row?.version ?? null };
  },
);

/** Publishes a draft: every case of the module opened from then on is opened under it. */
export const publishModuleVersion = operatorAction(z.object({ version: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ version: number }[]>`select admin.publish_module_version(${input.version}) as version`;
  return { version: row?.version ?? null };
});

/** Withdraws a published version for a defect, with the reason; its cases read the latest published. */
export const withdrawModuleVersion = operatorAction(
  z.object({ version: z.uuid(), reason: z.string().max(1000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ version: number }[]>`
      select admin.withdraw_module_version(${input.version}, ${input.reason}) as version`;
    return { version: row?.version ?? null };
  },
);

/** Discards a draft. */
export const discardModuleVersion = operatorAction(z.object({ version: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ version: number }[]>`select admin.discard_module_version(${input.version}) as version`;
  return { version: row?.version ?? null };
});

// ---------- The console of AI, for the operator (parity IA-016, IA-017, IA-020, IA-073) ----------

const note = z.string().max(500);
const outcome = (row: { r: string } | undefined) => ({ changed: row?.r === "changed" });

/** The ceiling of a task in every firm: autonomous, sampled with its share, or approval. */
export const setTaskCeiling = operatorAction(
  z.object({
    task: z.string().regex(/^[a-z][a-z0-9_.]{2,80}$/u),
    ceiling: z.enum(["autonomous", "sampled", "approval"]),
    percent: z.number().int().min(1).max(100).nullable(),
    note,
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: string }[]>`
      select admin.ai_task_ceiling(${input.task}, ${input.ceiling}, ${input.percent}, ${input.note}) as r`;
    return outcome(row);
  },
);

/** Holds a decision for every firm, a person deciding it whatever each firm chose, or releases it. */
export const holdDecision = operatorAction(
  z.object({ decision: z.string().regex(/^[a-z][a-z_]{2,40}$/u), hold: z.boolean(), note }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: string }[]>`
      select admin.autonomy_hold(${input.decision}, ${input.hold}, ${input.note}) as r`;
    return outcome(row);
  },
);

/** The exchange rate the console says the cost in reais by. */
export const setUsdBrl = operatorAction(
  z.object({ rate: z.number().positive().max(1000), note }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: string }[]>`select admin.set_ai_usd_brl(${input.rate}, ${input.note}) as r`;
    return outcome(row);
  },
);

/** One model's prices, in dollars per million tokens, with the page they were read on. */
export const setAiPrice = operatorAction(
  z.object({
    model: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,60}$/u),
    in: z.number().min(0).max(1000),
    out: z.number().min(0).max(1000),
    cacheRead: z.number().min(0).max(1000).nullable(),
    cacheWrite: z.number().min(0).max(1000).nullable(),
    source: z.string().max(300),
    note,
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: string }[]>`
      select admin.set_ai_price(${input.model}, ${input.in}, ${input.out}, ${input.cacheRead}, ${input.cacheWrite},
                                ${input.source}, ${input.note}) as r`;
    return outcome(row);
  },
);

/**
 * A new version of a task's text: the general one goes into force at once; a module's reaches the module's work only
 * through the module's next published version.
 */
export const writePromptVersion = operatorAction(
  z.object({
    task: z.string().regex(/^[a-z][a-z0-9_.]{2,80}$/u),
    module: moduleKey.nullable(),
    provider: z.enum(["anthropic", "gemini"]),
    model: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,60}$/u),
    effort: z.enum(EFFORTS).nullable(),
    maxTokens: z.number().int().min(16).max(128000),
    systemPrompt: z.string().min(1).max(100000),
    outputSchema: z.record(z.string(), z.unknown()),
    note,
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ version: number }[]>`
      select admin.write_prompt_version(${input.task}, ${input.module}, ${input.provider}, ${input.model},
                                        ${input.effort}, ${input.maxTokens}, ${input.systemPrompt},
                                        ${tx.json(input.outputSchema as never)}::jsonb, ${input.note}) as version`;
    return { version: row?.version ?? null };
  },
);

/** The executor's check in a firm, run by the queue. */
export const requestAiCheck = operatorAction(z.object({ firm: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select admin.ai_check(${input.firm}) as id`;
  return { check: row?.id ?? null };
});
