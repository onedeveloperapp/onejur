// The attendance's work in the worker (parity AT-013): a message of the outbox goes through its number's provider.
// The claim is a transaction of its own before the call, so a try that died after the vendor took it is never sent
// again; what the vendor answered is kept in another.
import { choicesOf } from "@onejur/whatsapp/rules";
import type { OutboundMessage } from "@onejur/whatsapp/types";
import type { TransactionSql } from "postgres";
import { whatsappSender, type WhatsAppTarget } from "../../../infra/whatsapp.ts";
import type { Handler } from "../../../infra/worker/types.ts";
import { meetingReminder, meetingWord } from "./meeting.ts";
import { clientLink } from "./link.ts";
import { dataCheck } from "./data-check.ts";
import { askQuestion } from "./questions.ts";
import { attendantTest } from "./attendant-test.ts";
import { suggest } from "./suggest.ts";
import { sendScheduled } from "./scheduled.ts";
import { fetchMedia } from "./media.ts";
import { paperAsk } from "./papers.ts";
import { clientNotice } from "./notice.ts";
import { transcribeAudio } from "./audio.ts";
import { push } from "./push.ts";
import { signatureLink } from "./signature.ts";
import { turn } from "./turn.ts";
import { teamWhatsapp, webLink, webUnlink, webWatch } from "./web.ts";

interface SendTarget extends WhatsAppTarget {
  to: string;
  kind: string;
  body: string | null;
}

export const handlers: Record<string, Handler> = {
  "msg.turn": turn,
  "msg.client_notice": clientNotice,
  "msg.meeting_word": meetingWord,
  "msg.meeting_reminder": meetingReminder,
  "msg.push": push,
  "msg.client_link": clientLink,
  "msg.signature_link": signatureLink,
  "msg.fetch_media": fetchMedia,
  "msg.transcribe_audio": transcribeAudio,
  "msg.paper_ask": paperAsk,
  "msg.data_check": dataCheck,
  "msg.question": askQuestion,
  "msg.wait_window":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ dropped: boolean }[]>`select worker.wait_window(${job.key}::uuid) as dropped`;
      log("wait_window", { dropped: row?.dropped === true });
    },
  "msg.attendant_test": attendantTest,
  "msg.suggest": suggest,
  "msg.send_scheduled": sendScheduled,
  "msg.web_link": webLink,
  "msg.web_unlink": webUnlink,
  "msg.web_watch": webWatch,
  "msg.team_whatsapp": teamWhatsapp,
  "msg.send": async ({ job, sql, log }) => {
    const [row] = await sql.begin(
      (tx) => tx<{ t: SendTarget | null }[]>`select worker.message_send_claim(${job.key}::uuid) as t`,
    );
    const target = row?.t;
    if (!target) return;
    const done =
      (outcome: "sent" | "failed" | "unconfirmed", id: string | null, code: string | null) =>
      async (tx: TransactionSql) => {
        await tx`select worker.message_sent(${job.key}::uuid, ${outcome}, ${id}, ${code})`;
        log("message_sent", { outcome, code });
      };
    const access = await whatsappSender(sql, target, "send_message");
    if (access.kind === "refused") return done("failed", null, access.code);
    const text = target.body ?? "";
    const choices = choicesOf(text);
    const message: OutboundMessage = choices ? { kind: "text", text, choices } : { kind: "text", text };
    const sent = await access.provider.send(target.to, message);
    await access.report(sent.ok || sent.error !== "token_invalid", sent.ok ? undefined : sent.error);
    if (sent.ok) return done("sent", sent.providerMessageId, null);
    if (sent.error === "unconfirmed") return done("unconfirmed", null, null);
    return done("failed", null, sent.error === "rejected" && sent.detail ? `rejected_${sent.detail}` : sent.error);
  },
};
