// The attendant's test phone (parity AT-038; the owner, 2026-12-03: it comes back simulating the conversation alone):
// what the person wrote read by the same decision as a real turn, with the firm's AI, recorded about the test and
// never waiting for a person; only the answer and what the attendant would do are written, on the test's own row.
// Nothing opens a case, sends a message or refers anyone.
import type { Handler } from "../../../infra/worker/types.ts";
import { decideTurn, type TurnResult, type TurnTarget } from "./turn.ts";

/** What the attendant would do besides answering, as the test phone says it. */
export interface TestOutcome {
  acts: "answer" | "open_case" | "triage" | "refer" | "call_team" | "meeting";
  area?: string;
  colleague?: string;
  why?: string;
  /** The rules on advertising flagged the answer: a person would press "Enviar". */
  held?: boolean;
  /** The firm has a person check OneJur's answers (reply_client): in a real conversation this one would wait for "Enviar". */
  approval?: boolean;
}

export function testOutcome(result: TurnResult, target: Pick<TurnTarget, "areas" | "referable">): TestOutcome {
  const held =
    result.reply_mode !== "draft" ? {} : result.draft_why === "publicity" ? { held: true } : { approval: true };
  if (result.open_case) {
    const area = target.areas.find((a) => a.id === result.open_case?.area_id)?.nome;
    return { acts: "open_case", ...(area ? { area } : {}), ...held };
  }
  if (result.refer) {
    const area = target.referable.find((a) => a.law_area === result.refer?.law_area);
    const colleague = area?.colegas.find((c) => c.id === result.refer?.colleague_id)?.name;
    return { acts: "refer", ...(colleague ? { colleague } : {}), ...(area ? { area: area.nome } : {}), ...held };
  }
  if (result.meeting) return { acts: "meeting", ...held };
  if (result.path === "team" || result.call_team) {
    return { acts: "call_team", ...(result.call_team ? { why: result.call_team } : {}), ...held };
  }
  if (result.path === "triage") return { acts: "triage", ...held };
  return { acts: "answer", ...held };
}

export const attendantTest: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: TurnTarget | null }[]>`select worker.attendant_test_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const result = await decideTurn(ctx, target, { type: "attendant_test", id });
  const outcome = testOutcome(result, target);
  return async (tx) => {
    const [done] = await tx<{ ok: boolean }[]>`
      select worker.attendant_test_done(${id}::uuid, ${result.reply}, ${result.area_intake ? tx.json(result.area_intake as never) : null}::jsonb,
        ${tx.json(outcome as never)}::jsonb, null) as ok`;
    ctx.log("attendant_test", { acts: outcome.acts, written: done?.ok === true });
  };
};
