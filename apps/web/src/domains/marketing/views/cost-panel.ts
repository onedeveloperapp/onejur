// The lists of the panel of costs (parity MK-038), pure so a test holds them. The costs the panel opened with keep their
// place while it is open, each filled in by what the server reads again; and what the panel itself gave counts as given
// even when that read leaves the cost out: the read of the period lists the costs of an earlier month only while they
// wait, so a cost of the month before, once confirmed, is in neither list, and would be counted as waiting again.
import type { CostChannelKey, CostChoiceItem } from "./cost-channels.tsx";

export type CostKey = `${CostChoiceItem["kind"]}:${string}`;

export const costKey = (item: Pick<CostChoiceItem, "kind" | "id">): CostKey => `${item.kind}:${item.id}`;

/** A channel given in this panel: by one cost's own choice, or by "Confirmar todos" (`all`). */
export interface GivenHere {
  channel: CostChannelKey;
  all: boolean;
}

export interface PanelLists {
  /** The costs under "Esperam a confirmação", in the place they opened in, then any that arrived since. */
  waiting: CostChoiceItem[];
  /** The costs of the period that had a channel when the panel opened. */
  done: CostChoiceItem[];
  /** Of the waiting, those still with no channel. */
  open: CostChoiceItem[];
  /** Of those, the ones "Confirmar todos" confirms: OneJur proposed a channel and the cost has its row. */
  proposed: CostChoiceItem[];
}

export function panelLists({
  opened,
  waiting,
  done,
  given,
  confirmedNow,
}: {
  opened: readonly CostChoiceItem[];
  waiting: readonly CostChoiceItem[];
  done: readonly CostChoiceItem[];
  given: ReadonlyMap<CostKey, GivenHere>;
  /** The line of a cost "Confirmar todos" confirmed that the server's read no longer lists. */
  confirmedNow: (channel: CostChannelKey) => string;
}): PanelLists {
  const fresh = new Map([...done, ...waiting].map((item) => [costKey(item), item]));
  const settled = (item: CostChoiceItem): CostChoiceItem => {
    const read = fresh.get(costKey(item)) ?? item;
    const mine = given.get(costKey(item));
    if (read.channel || !mine) return read;
    return { ...read, channel: mine.channel, done: mine.all ? confirmedNow(mine.channel) : read.done };
  };
  const kept = new Set(opened.map(costKey));
  const shown = [...opened, ...waiting.filter((item) => !kept.has(costKey(item)))].map(settled);
  const open = shown.filter((item) => item.channel === null);
  return {
    waiting: shown,
    done: done.filter((item) => !kept.has(costKey(item))),
    open,
    proposed: open.filter((item) => item.proposed !== null && item.row !== null),
  };
}
