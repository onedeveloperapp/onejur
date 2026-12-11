// The commands of the AI domain (docs/PLANO.md 4.3): who decides for the firm changes how OneJur takes a decision. The
// database checks again who may, the modes the decision allows and the share.
import { z } from "zod";
import { action } from "../../infra/action.ts";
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
