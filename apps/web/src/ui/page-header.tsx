// The top of a page (docs/PLANO.md 4.6; the canvas): the one <h1>, the "i" with what the page is for when it needs
// saying, and on the right what the page offers (its actions, or the LiveLine of the home). The page's main act
// (`primary`) closes the row on a computer and, on a phone, stays on the title's row while the rest goes under it, so
// it never ends alone on the last line. A hint past its 200 characters is cut where it is drawn and said in the log,
// never a page that fails: the catalogs are measured by hint-budget.test.ts.
import type { ReactNode } from "react";
import { InfoHint } from "./info-hint.tsx";
import { say } from "./words.ts";

export const HINT_LIMIT = 200;

/** The text behind an "i": as written, or cut at the limit with a word in the log. */
export function hintText(text: string): string {
  if (text.length <= HINT_LIMIT) return text;
  console.warn("hint_too_long", text.length);
  return `${text.slice(0, HINT_LIMIT - 1).trimEnd()}…`;
}

export function PageHeader({
  title,
  hint,
  aside,
  primary,
}: {
  title: string;
  hint?: string;
  /** What else the page offers, beside its main act. */
  aside?: ReactNode;
  /** The page's main act ("Nova tarefa"). */
  primary?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 md:items-end">
      <div className="order-1 flex min-w-0 items-center gap-2">
        <h1 className="text-text-primary-dark text-3xl font-extrabold">{title}</h1>
        {hint ? <InfoHint text={hintText(hint)} openLabel={say("info.open")} closeLabel={say("info.close")} /> : null}
      </div>
      {primary ? <div className="order-2 flex shrink-0 items-center md:order-3">{primary}</div> : null}
      {aside ? (
        <div className="order-3 flex basis-full flex-wrap items-center gap-3 md:order-2 md:ml-auto md:basis-auto">
          {aside}
        </div>
      ) : null}
    </div>
  );
}
