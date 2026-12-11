// The commands of the AI domain (docs/PLANO.md 4.3): who decides for the firm changes how OneJur takes a decision, and
// the operator prepares, publishes, withdraws and discards a module's versions. The database checks again who may.
import { z } from "zod";
import { action, operatorAction } from "../../infra/action.ts";
import { AUTONOMY_MODES } from "./rules.ts";

/** How OneJur takes one decision in the firm, from now on. */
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
