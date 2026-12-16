// The words of a cost of marketing and its channel (parity MK-037, MK-038), said on the server for the islands that
// confirm or change it: on Resultados por canal and on a bill of the books. The island gets every text already said,
// and the catalog's lines it fills itself.
import { template as kitTemplate } from "../../../ui/words.ts";
import type { CostChoiceItem } from "./cost-channels.tsx";
import { reais } from "./funnel.ts";
import { givenAsProposed, proposalWhy, type BillChannel, type CostChannel, type CostItem } from "./results.ts";
import { has, islandWords, t } from "./words.ts";

const DAY = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** A day ("2026-11-30") or an instant, as people write it in Brasília: "30/11/2026". */
export function dayOf(value: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (day) return `${day[3]}/${day[2]}/${day[1]}`;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? value : DAY.format(at);
}

/** The three channels of a cost by their names: Anúncio, Procura direta, Geral. */
export function costChannelNames(): Record<CostChannel, string> {
  return { ads: t("origin.ads"), organic: t("origin.organic"), general: t("cost.channel.general") };
}

/** How OneJur came to its proposal of a cost's channel, or why it has none yet. */
export function costWhy(item: CostItem): string {
  const why = proposalWhy(item);
  const channel = why.channel && has(why.channel) ? t(why.channel) : "";
  return has(why.key) ? t(why.key, { ...why.values, channel }) : "";
}

/** Who gave a cost its channel and when: "Anúncio · proposto pelo OneJur, confirmado por Ana em 30/11/2026". */
export function costDone(item: Pick<CostItem, "channel" | "proposed" | "who" | "at">): string | null {
  if (!item.channel) return null;
  const channel = costChannelNames()[item.channel];
  const day = item.at ? dayOf(item.at) : "";
  const proposed = givenAsProposed(item);
  return item.who
    ? t(proposed ? "cost.done.proposed" : "cost.done.chosen", { channel, who: item.who, day })
    : t(proposed ? "cost.done.proposed_none" : "cost.done.chosen_none", { channel, day });
}

/** A cost as its island draws it. */
export function costChoice(item: CostItem): CostChoiceItem {
  const paid = item.kind === "entry" || item.status !== "open";
  const when = paid
    ? t("cost.paid_on", { day: dayOf(item.paidOn ?? item.day) })
    : t("cost.due_on", { day: dayOf(item.day) });
  return {
    kind: item.kind,
    id: item.id,
    row: item.row,
    title: item.payee ?? item.description ?? t("cost.no_name"),
    line: [item.payee && item.description ? item.description : null, when].filter(Boolean).join(" · "),
    amount: reais(item.cents),
    why: item.channel ? null : costWhy(item),
    proposed: item.proposed,
    channel: item.channel,
    done: costDone(item),
  };
}

/** A bill of the books with its channel, as a cost. */
export function billCost(
  channel: BillChannel,
  bill: {
    id: string;
    counterparty: string | null;
    description: string | null;
    cents: number | string;
    due_on: string;
    paid_on: string | null;
    status: string;
  },
): CostItem {
  return {
    row: null,
    kind: "bill",
    id: bill.id,
    payee: bill.counterparty,
    description: bill.description,
    cents: Number(bill.cents),
    day: bill.due_on,
    paidOn: bill.paid_on,
    status: bill.status,
    proposed: channel.proposed,
    proposedBy: channel.proposed_by,
    reason: channel.reason,
    failed: channel.failed,
    channel: channel.channel,
    who: channel.who,
    at: channel.at,
  };
}

/**
 * The line a bill of marketing carries on the list of bills: its channel, what OneJur proposes for a person to confirm
 * (or that it could not read it), or that OneJur is still proposing, which is OneJur's work and asks nobody. Under the
 * name "Canal de marketing" (a fact of the bill's own page, `labelled`) it leaves that name out.
 */
export function billChannelLine(channel: BillChannel, labelled = false): { text: string; waiting: boolean } {
  const names = costChannelNames();
  if (channel.channel) {
    const name = names[channel.channel];
    return { text: labelled ? name : t("bill.channel_line", { channel: name }), waiting: false };
  }
  if (channel.proposed) {
    const name = names[channel.proposed];
    return {
      text: t(labelled ? "bill.channel_fact_waiting" : "bill.channel_waiting", { channel: name }),
      waiting: true,
    };
  }
  if (channel.failed) return { text: t(labelled ? "bill.channel_fact_none" : "bill.channel_none"), waiting: true };
  return { text: t("cost.why.pending"), waiting: false };
}

/** The words the islands of a cost's channel fill: their lines, the refusals and the "i"'s labels. */
export function costChoiceWords(): Record<string, string> {
  return {
    ...islandWords(["cost.", "error."]),
    "info.open_card": kitTemplate("info.open_card"),
    "info.close": kitTemplate("info.close"),
  };
}
