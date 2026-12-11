// A measure by day as bars (docs/PLANO.md 4.6; the dataviz rules): one series, so one hue and no legend; thin bars
// with a 2px gap, rounded at the top and standing on the baseline; the first and last day under the axis; each day's
// words in a tooltip on hover, over the whole column so the target is bigger than the bar; and the same days as a
// table behind "Ver como tabela", which is what a screen reader and the keyboard read. Drawn on the server.
import { cn } from "./cn.ts";

export interface DayBar {
  key: string;
  /** The day under the axis, short ("08/12"). */
  short: string;
  value: number;
  /** The day and its value in words, for the tooltip and the table. */
  day: string;
  said: string;
}

export function DayBars({
  bars,
  label,
  words,
  className,
}: {
  bars: DayBar[];
  /** What the bars measure, for the table's caption. */
  label: string;
  words: { show: string; day: string; value: string };
  className?: string;
}) {
  const max = Math.max(0, ...bars.map((bar) => bar.value));
  // Every day at zero draws an empty plot: nothing is shown, and the caller's sentence says why (no call, or calls of
  // an unknown cost).
  if (max === 0) return null;
  const first = bars[0];
  const last = bars.at(-1);
  return (
    <figure className={cn("flex flex-col gap-1.5", className)}>
      <div aria-hidden className="border-grey-200 flex h-32 items-end gap-0.5 border-b">
        {bars.map((bar) => (
          <div key={bar.key} className="group relative flex h-full min-w-0 flex-1 items-end">
            <span
              className="bg-primary w-full rounded-t"
              style={{ height: max > 0 && bar.value > 0 ? `${Math.max(2, (bar.value * 100) / max)}%` : "0" }}
            />
            <span className="bg-text-primary-dark text-text-contrast invisible absolute bottom-full left-1/2 z-20 mb-1.5 w-max -translate-x-1/2 rounded-md px-2.5 py-1.5 text-xs shadow-md group-hover:visible">
              {bar.day} · {bar.said}
            </span>
          </div>
        ))}
      </div>
      {first && last ? (
        <div aria-hidden className="text-text-muted flex justify-between text-xs tabular-nums">
          <span>{first.short}</span>
          <span>{last.short}</span>
        </div>
      ) : null}
      <details className="text-sm">
        <summary className="text-primary-dark w-fit cursor-pointer font-semibold">{words.show}</summary>
        <table className="mt-2 w-full text-left text-sm">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr className="text-text-muted text-xs">
              <th scope="col" className="py-1 font-semibold">
                {words.day}
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                {words.value}
              </th>
            </tr>
          </thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.key} className="border-grey-100 border-t">
                <td className="text-text-secondary-dark py-1">{bar.day}</td>
                <td className="text-text-primary py-1 text-right tabular-nums">{bar.said}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
