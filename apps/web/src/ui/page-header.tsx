// The top of a page (docs/PLANO.md 4.6; the canvas): the one <h1>, the "i" with what the page is for when it needs
// saying, and on the right what the page offers (its action, or the LiveLine of the home).
import type { ReactNode } from "react";
import { InfoHint } from "./info-hint.tsx";
import { say } from "./words.ts";

export const HINT_LIMIT = 200;

export function PageHeader({ title, hint, aside }: { title: string; hint?: string; aside?: ReactNode }) {
  if (hint && hint.length > HINT_LIMIT) throw new Error("hint_too_long");
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="text-text-primary-dark text-3xl font-extrabold">{title}</h1>
        {hint ? <InfoHint text={hint} openLabel={say("info.open")} closeLabel={say("info.close")} /> : null}
      </div>
      {aside ? <div className="flex flex-wrap items-center gap-3">{aside}</div> : null}
    </div>
  );
}
