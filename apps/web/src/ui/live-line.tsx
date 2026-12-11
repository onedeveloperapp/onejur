"use client";

// "Conferido às" and "Não foi possível conferir desde" (D2, approved), at the top of a screen: when the screen was last
// confirmed current, and, when a check fails, since when, with "Tentar de novo". It reads the logged area's live
// island; the kit's page draws its states with `demo`.
import { useLive } from "../infra/live/live-root.tsx";
import { cn } from "./cn.ts";
import { fillTemplate } from "./fill-template.ts";
import { clock } from "./time.ts";

export interface LiveLineWords {
  /** "Conferido às {time}". */
  checked: string;
  /** "Não foi possível conferir desde {time}. O que está na tela é de {time}." */
  failing: string;
  retry: string;
  busy: string;
}

export function LiveLine({
  words,
  demo,
  className,
}: {
  words: LiveLineWords;
  demo?: { checkedAt: number; failing: boolean };
  className?: string;
}) {
  const live = useLive();
  const checkedAt = demo?.checkedAt ?? live?.checkedAt;
  if (checkedAt === undefined) return null;
  const since = demo ? (demo.failing ? demo.checkedAt : null) : (live?.failingSince ?? null);
  if (since === null) {
    return (
      <span className={cn("text-text-muted flex items-center gap-2 text-sm", className)}>
        <span aria-hidden className="bg-success size-2 shrink-0 rounded-full" />
        {fillTemplate(words.checked, { time: clock(checkedAt) })}
      </span>
    );
  }
  return (
    <span role="status" className={cn("text-text-secondary-dark flex items-start gap-2.5 text-sm", className)}>
      <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
        {fillTemplate(words.failing, { time: clock(since) })}
        <button
          type="button"
          onClick={() => live?.check()}
          aria-disabled={live?.checking || undefined}
          className="text-primary hover:text-primary-strong cursor-pointer font-semibold"
        >
          {live?.checking ? words.busy : words.retry}
        </button>
      </span>
    </span>
  );
}
