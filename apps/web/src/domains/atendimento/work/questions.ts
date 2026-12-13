// The questions about what the client's account lacks, asked in the conversation one at a time (parity AT-043, AT-045,
// CA-032): how many there are said once, then each question alone; the client's next text answers it
// (private.question_said), kept with the WhatsApp as the channel, and the next comes with a word that it was noted;
// something other than a text while a question waits has the question asked again, to be answered in words. Nothing is
// asked while a document asked or the check of the client's data holds the conversation, outside the 24 hours, with a
// person holding the conversation, or after SAIR.
import type { Handler } from "../../../infra/worker/types.ts";
import { t } from "../views/words.ts";

export interface QuestionTarget {
  org_id: string;
  first_name: string | null;
  asked: string | null;
  asked_open: boolean;
  next: { answer_id: string; question: string } | null;
  left: number;
  busy: boolean;
  can_write: boolean;
}

export type QuestionWhy = "fresh" | "answered" | "again";

/** What OneJur writes, and the question it keeps as asked; null when there is nothing to say. */
export function questionWords(
  target: Pick<QuestionTarget, "asked_open" | "next" | "left">,
  why: QuestionWhy,
): { body: string; asked: string | null } | null {
  const next = target.next;
  if (why === "answered") {
    if (!next) return { body: t("question.done"), asked: null };
    return { body: `${t("question.noted")}\n\n${next.question}`, asked: next.answer_id };
  }
  if (!next) return null;
  if (why === "again") return { body: `${t("question.in_words")}\n\n${next.question}`, asked: next.answer_id };
  // Already asked and not yet answered: nothing new to say.
  if (target.asked_open) return null;
  const intro = target.left > 1 ? t("question.intro_many", { count: String(target.left) }) : t("question.intro_one");
  return { body: `${intro}\n\n${next.question}`, asked: next.answer_id };
}

export const askQuestion: Handler = async (ctx) => {
  const why: QuestionWhy =
    typeof ctx.job.payload.answered === "string" ? "answered" : ctx.job.payload.again === true ? "again" : "fresh";
  const [row] = await ctx.sql<{ t: QuestionTarget | null }[]>`
    select worker.question_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target || !target.can_write || target.busy) return;
  const words = questionWords(target, why);
  if (!words) return;
  return async (tx) => {
    const [done] = await tx<{ ok: boolean }[]>`
      select worker.question_write(${ctx.job.key}::uuid, ${words.body}, ${words.asked}::uuid) as ok`;
    ctx.log("question", { written: done?.ok === true, why, asked: Boolean(words.asked) });
  };
};
