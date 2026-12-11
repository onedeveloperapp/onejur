// What waits for the person (docs/PLANO.md 4.6; the canvas's "Esperando por você"): each row leads with the icon of
// what it is (or the dot of its state), says it in one line and one under it, when it is due, and opens where it is
// done. A phone stacks the row's own action under its words.
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { DOT, ICON, TINT, type Tone } from "./tone.ts";

export interface AttentionItem {
  id: string | number;
  title: string;
  line?: string;
  due?: { label: string; late?: boolean };
  href?: string;
  /** The act the row opens ("Ler a petição"); without one, the title is the link. */
  action?: string;
  tone?: Tone;
  icon?: ReactNode;
}

export function AttentionList({ items, className }: { items: readonly AttentionItem[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col", className)}>
      {items.map((item) => {
        const tone = item.tone ?? "primary";
        return (
          <li
            key={item.id}
            className="border-grey-50 relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-3 last:border-b-0"
          >
            {item.icon ? (
              <span
                aria-hidden
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-[10px]",
                  TINT[tone],
                  ICON[tone],
                )}
              >
                {item.icon}
              </span>
            ) : (
              <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", DOT[tone])} />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-text-primary text-base font-semibold">
                {item.href && !item.action ? (
                  <Link
                    href={item.href}
                    className="text-text-primary hover:text-primary-strong after:absolute after:inset-0"
                  >
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </span>
              {item.line ? <span className="text-text-muted text-xs">{item.line}</span> : null}
            </div>
            {item.due ? (
              <span className="text-text-primary flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                {item.due.late ? <span aria-hidden className="bg-error size-2 rounded-full" /> : null}
                {item.due.label}
              </span>
            ) : null}
            {item.href && item.action ? (
              <Link
                href={item.href}
                className="relative shrink-0 text-sm font-semibold max-sm:basis-full max-sm:pl-[22px]"
              >
                {item.action}
              </Link>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
