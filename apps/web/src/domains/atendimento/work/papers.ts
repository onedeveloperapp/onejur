// OneJur's word about documents in the conversation (parity AT-040, CA-037): what just arrived said back, or that the
// case goes on without the one the client does not have, and the next document owed asked, one at a time, by whose it
// is (the client's own, or of another person of the case, by their first name), the refused one first with why, the
// ones the client may not have last, saying that "não tenho" answers them; the file the client sends next answers it
// (worker.media_stored), and "não tenho" too (private.paper_not_have).
// Nothing is written outside the 24 hours, with a person holding the conversation, or after SAIR.
import type { Handler } from "../../../infra/worker/types.ts";
import { has, t } from "../views/words.ts";

interface PaperTarget {
  org_id: string;
  first_name: string | null;
  received: { name: string | null; kind: string } | null;
  asked: string | null;
  next: {
    need_id: string;
    name: string | null;
    kind: string;
    refused: string | null;
    whose: string | null;
    essential?: boolean;
  } | null;
  can_write: boolean;
}

/** What a document is called, with its article: its own name in the case, or the words of its kind. */
export function documentWords(name: string | null, kind: string): string {
  if (name?.trim()) return t("notice.document.named", { name: name.trim() });
  const key = `notice.document.${kind}`;
  return has(key) ? t(key) : t("notice.document.other");
}

export function paperWords(target: Pick<PaperTarget, "received" | "next"> & { notHave?: boolean }): string | null {
  const parts: string[] = [];
  if (target.received)
    parts.push(t("paper.received", { document: documentWords(target.received.name, target.received.kind) }));
  else if (target.notHave) parts.push(t("paper.not_have"));
  const next = target.next;
  if (next) {
    const document = documentWords(next.name, next.kind);
    const optional = next.essential === false;
    if (next.refused) parts.push(t("paper.again", { document, reason: next.refused.replace(/[.\s]+$/u, "") }));
    else if (optional && next.whose) parts.push(t("paper.ask_optional_of", { document, name: next.whose }));
    else if (optional) parts.push(t("paper.ask_optional", { document }));
    else if (next.whose) parts.push(t("paper.ask_of", { document, name: next.whose }));
    else parts.push(t("paper.ask", { document }));
    if (optional) parts.push(t("paper.optional_tail"));
  } else if (target.received || target.notHave) {
    parts.push(t("paper.all"));
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

export const paperAsk: Handler = async (ctx) => {
  const received = typeof ctx.job.payload.received === "string" ? ctx.job.payload.received : null;
  const notHave = typeof ctx.job.payload.not_have === "string";
  const [row] = await ctx.sql<{ t: PaperTarget | null }[]>`
    select worker.paper_ask_target(${ctx.job.key}::uuid, ${received}::uuid) as t`;
  const target = row?.t;
  if (!target || !target.can_write) return;
  // Already asked and not yet answered: nothing new to say.
  if (!received && !notHave && target.asked && target.next?.need_id === target.asked) return;
  const body = paperWords({ ...target, notHave });
  if (!body) return;
  return async (tx) => {
    const [done] = await tx<{ ok: boolean }[]>`
      select worker.paper_ask_write(${ctx.job.key}::uuid, ${body}, ${target.next?.need_id ?? null}::uuid) as ok`;
    ctx.log("paper_ask", { written: done?.ok === true, asked: Boolean(target.next) });
  };
};
