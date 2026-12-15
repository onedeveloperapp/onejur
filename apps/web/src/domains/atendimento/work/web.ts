// WhatsApp Web through the platform's OpenWA, the way of the pilot (the user, 2026-12-15): the worker, the only one that
// speaks to OpenWA, links a number by its QR (a firm's, or OneJur's own), ends the sessions no number uses, watches
// whether each number answers, and sends the lines of the bell that cannot wait to the people's own WhatsApp from
// OneJur's number. Every call to OpenWA happens outside a transaction; what came of it is written in one of its own.
import { BRAND } from "@onejur/content";
import { message } from "../../../infra/messages.ts";
import { webSender, webSessions } from "../../../infra/whatsapp.ts";
import type { TransactionSql } from "postgres";
import type { Handler } from "../../../infra/worker/types.ts";
import { t as words } from "../views/words.ts";

interface LinkTarget {
  id: string;
  org_id: string | null;
  session_id: string | null;
  state: string;
  again: boolean;
  created_at: string;
}

/** How long a QR is offered before the linking expires: WhatsApp gives a few QR in a row, then stops. */
const LINK_MINUTES = 5;
const POLL_MS = 2500;

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** A session's name at OpenWA: letters, digits and hyphens, 3 to 50; the linking's id keeps it unique. */
export const sessionName = (link: LinkTarget): string =>
  `onejur-${link.org_id ? "escritorio" : "plataforma"}-${link.id.replace(/-/gu, "").slice(0, 16)}`;

export const webLink: Handler = async ({ job, sql, signal, log }) => {
  const read = async () => {
    const [row] = await sql<{ t: LinkTarget | null }[]>`select worker.web_link_target(${job.key}::uuid) as t`;
    return row?.t ?? null;
  };
  const ended = (state: "expired" | "failed", code: string) => async (tx: TransactionSql) => {
    await tx`select worker.web_link_ended(${job.key}::uuid, ${state}, ${code})`;
    log("web_link_ended", { state, code });
  };
  const target = await read();
  if (!target) return;
  const sessions = webSessions();
  if (!sessions) return ended("failed", "openwa_not_configured");

  let session = target.session_id;
  if (!session) {
    const made = await sessions.create(sessionName(target));
    if (!made) return ended("failed", "openwa_unavailable");
    session = made.id;
    const [kept] = await sql<{ open: boolean }[]>`
      select worker.web_link_progress(${job.key}::uuid, ${session}, null) as open`;
    if (!kept?.open) return;
    // OneJur's door on the session, signed with the platform's secret; a session that cannot deliver is no number.
    if (!(await sessions.webhook(session, sessions.webhookUrl, sessions.webhookSecret))) {
      return ended("failed", "openwa_unavailable");
    }
  }
  await sessions.start(session);

  const deadline = Math.min(Date.parse(target.created_at), Date.now()) + LINK_MINUTES * 60_000;
  let written: string | null | undefined;
  while (Date.now() < deadline && !signal.aborted) {
    const now = await read();
    if (!now) return;
    const state = await sessions.read(session);
    if (state === "missing") return ended("failed", "session_missing");
    if (state && state.status === "ready" && state.phone) {
      const [row] = await sql<{ outcome: string }[]>`
        select worker.web_link_linked(${job.key}::uuid, ${state.phone}) as outcome`;
      const outcome = row?.outcome ?? "ended";
      log("web_link", { outcome, again: target.again });
      // A phone that may not be this number leaves the session at once: never a number of somebody else's phone.
      if (outcome !== "linked" && outcome !== "ended") {
        await sessions.logout(session);
        if (!target.again) await sessions.remove(session);
      }
      return;
    }
    if (state && (state.status === "failed" || state.status === "disconnected")) await sessions.start(session);
    const qr = state?.status === "qr_ready" ? await sessions.qr(session) : null;
    if (qr !== written) {
      const [row] = await sql<
        { open: boolean }[]
      >`select worker.web_link_progress(${job.key}::uuid, null, ${qr}) as open`;
      if (!row?.open) return;
      written = qr;
    }
    await wait(POLL_MS, signal);
  }
  if (signal.aborted) throw new Error("stopped");
  return ended("expired", "qr_not_read");
};

/** A session no number uses any more: unlinked from the phone and removed at OpenWA, then kept as ended. */
export const webUnlink: Handler = async ({ job, sql, log }) => {
  const [row] = await sql<{ due: boolean }[]>`select worker.web_unlink_due(${job.key}) as due`;
  if (!row?.due) return;
  const sessions = webSessions();
  if (!sessions) throw new Error("openwa_not_configured");
  await sessions.logout(job.key);
  if (!(await sessions.remove(job.key))) throw new Error("openwa_unavailable");
  return async (tx) => {
    await tx`select worker.web_unlinked(${job.key})`;
    log("web_unlinked", {});
  };
};

/** Whether each number of WhatsApp Web answers; a session that stopped is started again on the way. */
export const webWatch: Handler = async ({ sql, log }) => {
  const sessions = webSessions();
  if (!sessions) return;
  const [row] = await sql<{ t: { kind: "firm" | "platform"; id: string; session_id: string }[] }[]>`
    select worker.web_watch_targets() as t`;
  const counts: Record<string, number> = {};
  for (const target of row?.t ?? []) {
    const state = await sessions.read(target.session_id);
    if (state && state !== "missing" && (state.status === "failed" || state.status === "disconnected")) {
      await sessions.start(target.session_id);
    }
    const status = state === "missing" ? "missing" : state === null ? "unreachable" : state.status;
    const [saved] = await sql<{ s: string }[]>`
      select worker.web_watch_saved(${target.kind}, ${target.id}::uuid, ${status}) as s`;
    const s = saved?.s ?? "nothing";
    counts[s] = (counts[s] ?? 0) + 1;
  }
  log("web_watch", counts);
};

interface TeamTarget {
  to: string;
  session_id: string;
  message_key: string;
  params: Record<string, unknown>;
  link: string | null;
}

/** The words of a line of the bell on a person's WhatsApp: the line, and where to open it when the app has an address. */
export function teamText(target: Pick<TeamTarget, "message_key" | "params" | "link">, origin: string | null): string {
  const line = message(target.message_key, target.params) ?? words("team_whatsapp.fallback");
  const open = target.link && origin ? words("team_whatsapp.open", { link: `${origin}${target.link}` }) : null;
  return [words("team_whatsapp.head", { brand: BRAND.name }), line, open].filter(Boolean).join("\n\n");
}

export const teamWhatsapp: Handler = async ({ job, sql, log }) => {
  const [row] = await sql.begin(
    (tx) => tx<{ t: TeamTarget | null }[]>`select worker.team_whatsapp_claim(${job.key}::bigint) as t`,
  );
  const target = row?.t;
  if (!target) return;
  const done = (outcome: "sent" | "failed" | "unconfirmed", code: string | null) => async (tx: TransactionSql) => {
    await tx`select worker.team_whatsapp_sent(${job.key}::bigint, ${outcome}, ${code})`;
    log("team_whatsapp", { outcome, code });
  };
  const provider = webSender(target.session_id);
  if (!provider) return done("failed", "openwa_not_configured");
  const origin = process.env.APP_ORIGIN?.trim().replace(/\/+$/u, "") || null;
  const sent = await provider.send(target.to, { kind: "text", text: teamText(target, origin) });
  if (sent.ok) return done("sent", null);
  if (sent.error === "unconfirmed") return done("unconfirmed", null);
  return done("failed", sent.error);
};
