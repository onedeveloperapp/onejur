// The firm's management's e-mail (parity TR-080; docs/PLANO.md 4.5): the weekly summary, written when its notice is
// sent from what the database holds then (worker.weekly_digest_read), never from the notice's params alone. Only
// numbers: never a client, a lawsuit's number or a person. With nothing left to say, or the person gone, no longer
// deciding for the firm or the summary stopped since, nothing is sent. The one-click stop goes in the body and in the
// headers a mail program reads (RFC 8058). The real sending waits on the owner's domain sender (D11): until then the
// e-mail adapter answers as the environment lets it (no key, no send).
import type { EmailRenderer } from "../../../infra/notices.ts";
import { digestEmpty, digestText, readWeekFacts } from "../views/resumo.ts";
import { say, t } from "../views/words.ts";

interface DigestRead {
  email: string;
  firm_name: string | null;
  facts: unknown;
  stop_token: string;
}

export const emails: Record<string, EmailRenderer> = {
  "work.weekly_digest": async ({ sql, notice }) => {
    const origin = process.env.APP_ORIGIN?.replace(/\/+$/u, "");
    if (!origin) return null;
    const [row] = await sql<{ r: DigestRead | null }[]>`select worker.weekly_digest_read(${notice.id}) as r`;
    const read = row?.r;
    if (!read) return null;
    const facts = readWeekFacts(read.facts);
    if (!facts || digestEmpty(facts)) return null;
    const text = digestText(facts, read.firm_name ?? "", say);
    const stop = `${origin}/parar-resumo/${read.stop_token}`;
    return {
      to: [read.email],
      subject: text.subject,
      content: {
        preview: text.preview,
        heading: text.heading,
        paragraphs: text.paragraphs,
        action: { label: t("digest.action"), href: `${origin}/controladoria` },
        notes: [...text.notes, t("digest.stop", { url: stop })],
      },
      headers: {
        "List-Unsubscribe": `<${origin}/api/resumo/parar?t=${read.stop_token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    };
  },
};
