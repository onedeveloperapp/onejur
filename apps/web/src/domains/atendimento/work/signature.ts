// The signing links written by OneJur on the WhatsApp (parity AT-041): each open envelope's address said once to each
// signer, inside the 24 hours, never to who asked to stop nor while a person holds the conversation. The database
// checks each one again and writes it.
import type { Handler } from "../../../infra/worker/types.ts";
import { has, t } from "../views/words.ts";

interface SignTarget {
  org_id: string;
  items: { envelope_id: string; party_id: string; kind: string; url: string; first_name: string }[];
}

/** What a paper is called to the client, with its article. */
const paperWords = (kind: string) => {
  const key = `sign.paper.${kind}`;
  return has(key) ? t(key) : t("sign.paper.other");
};

export const signatureLink: Handler = async (ctx) => {
  const [row] = await ctx.sql<
    { t: SignTarget | null }[]
  >`select worker.signature_link_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target || target.items.length === 0) return;
  const items = target.items.map((item) => ({
    envelope_id: item.envelope_id,
    party_id: item.party_id,
    body: t("sign.chat", {
      hello: item.first_name ? t("meeting.hello", { name: item.first_name }) : t("meeting.hello_none"),
      paper: paperWords(item.kind),
      url: item.url,
    }),
  }));
  return async (tx) => {
    const [done] = await tx<{ n: number }[]>`
      select worker.signature_link_write(${ctx.job.key}::uuid, ${tx.json(items as never)}::jsonb) as n`;
    ctx.log("signature_links_written", { written: done?.n ?? 0 });
  };
};
