// A browser's notice to a person of the firm (parity AT-054): a line of their bell, in its catalog's words, or a
// client's message in a conversation they hold, with the name and the start of the message; sent to each device where
// they allowed it, and each device's answer kept (one the push service no longer knows is dropped).
import { BRAND } from "@onejur/content";
import { message } from "../../../infra/messages.ts";
import { sendPush, type PushDevice } from "../../../infra/push/send.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface PushTarget {
  kind: "notice" | "message";
  message_key?: string;
  params?: Record<string, unknown>;
  name?: string;
  body?: string;
  href: string;
  tag: string;
  devices: PushDevice[];
}

export const push: Handler = async (ctx) => {
  const [row] = await ctx.sql<{ t: PushTarget | null }[]>`select worker.push_target(${ctx.job.key}) as t`;
  const target = row?.t;
  if (!target || target.devices.length === 0) return;
  const notice =
    target.kind === "notice"
      ? { title: (target.message_key && message(target.message_key, target.params ?? {})) || BRAND.name, body: "" }
      : { title: target.name ?? BRAND.name, body: target.body ?? "" };
  const outcomes = await sendPush(target.devices, { ...notice, href: target.href, tag: target.tag });
  if (outcomes.length === 0) return;
  return async (tx) => {
    for (const done of outcomes) await tx`select worker.push_settled(${done.id}::uuid, ${done.outcome})`;
    ctx.log("push_sent", {
      ok: outcomes.filter((o) => o.outcome === "ok").length,
      gone: outcomes.filter((o) => o.outcome === "gone").length,
      failed: outcomes.filter((o) => o.outcome === "failed").length,
    });
  };
};
