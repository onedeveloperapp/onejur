// The Agenda's e-mail (parity TR-044; docs/PLANO.md 4.5): the e-mail of the morning, written when its notice is sent
// from what the database holds then (worker.morning_email_read), never from the notice's params alone, so a deadline
// cancelled since the reservation is not said. Each line says the act (or "Prazo"), the case's number and the
// lawsuit's, and when; never a typed title. With nothing left to say, or the person gone or the e-mail stopped since,
// nothing is sent. The one-click stop goes in the body and in the headers a mail program reads (RFC 8058).
import type { EmailRenderer } from "../../../infra/notices.ts";
import { digestEmpty, digestFor, readAgendaItems } from "../views/agenda.ts";
import { dayWords, lineWords, say, t } from "../views/words.ts";

interface MorningRead {
  email: string;
  firm_name: string | null;
  day: string;
  user_id: string;
  whole_firm: boolean;
  items: unknown;
  stop_token: string;
}

export const emails: Record<string, EmailRenderer> = {
  "work.morning_email": async ({ sql, notice }) => {
    const origin = process.env.APP_ORIGIN?.replace(/\/+$/u, "");
    if (!origin) return null;
    const [row] = await sql<{ r: MorningRead | null }[]>`select worker.morning_email_read(${notice.id}) as r`;
    const read = row?.r;
    if (!read) return null;
    const day = String(read.day).slice(0, 10);
    const digest = digestFor(
      readAgendaItems(read.items),
      { userId: read.user_id, wholeFirm: read.whole_firm },
      day,
      notice.reserved_at,
      say,
    );
    if (digestEmpty(digest)) return null;
    const count = digest.today.length + digest.next.length;
    const stop = `${origin}/parar-email/${read.stop_token}`;
    const paragraphs = [
      ...(digest.today.length > 0
        ? [t("email.today", { day: dayWords(day) }), ...digest.today.map((line) => lineWords(line, day, null).text)]
        : [t("email.today_none", { day: dayWords(day) })]),
      ...(digest.next.length > 0
        ? [t("email.next"), ...digest.next.map((line) => lineWords(line, day, null).text)]
        : []),
    ];
    return {
      to: [read.email],
      subject: t(count === 1 ? "email.subject_one" : "email.subject_many", { count }),
      content: {
        preview: t(read.whole_firm ? "email.preview_firm" : "email.preview_mine", { firm: read.firm_name ?? "" }),
        heading: t("email.heading", { day: dayWords(day) }),
        paragraphs,
        action: { label: t("email.action"), href: `${origin}/agenda?modo=dia` },
        notes: [t(read.whole_firm ? "email.note_firm" : "email.note_mine"), t("email.stop", { url: stop })],
      },
      headers: {
        "List-Unsubscribe": `<${origin}/api/agenda/parar?t=${read.stop_token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    };
  },
};
