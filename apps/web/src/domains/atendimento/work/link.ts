// The client's link written by OneJur on the WhatsApp (parity AT-047): to each adult of a case in formation who never
// had one, inside the 24 hours, when the firm lets OneJur send it alone (the decision send_client_link); with the
// firm's own words before the address (AT-026) or the platform's. The database checks each one again and writes it.
import { appOrigin } from "../../../infra/signatures.ts";
import type { Handler } from "../../../infra/worker/types.ts";
import { t } from "../views/words.ts";

interface LinkTarget {
  org_id: string;
  mode: "auto" | "sampled" | "approval" | null;
  link_steps: string | null;
  items: { party_id: string; first_name: string }[];
}

export const clientLink: Handler = async (ctx) => {
  const [row] = await ctx.sql<{ t: LinkTarget | null }[]>`select worker.client_link_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target || target.items.length === 0 || target.mode !== "auto") return;
  const words = target.link_steps || t("turn.link");
  const items = target.items.map((item) => ({ party_id: item.party_id, body: words }));
  return async (tx) => {
    const [done] = await tx<{ n: number }[]>`
      select worker.client_link_write(${ctx.job.key}::uuid, ${tx.json(items as never)}::jsonb, ${appOrigin()}) as n`;
    ctx.log("client_links_written", { written: done?.n ?? 0 });
  };
};
