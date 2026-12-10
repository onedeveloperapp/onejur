// What a part shows while it loads (D2, approved: the skeleton in the card's shape, never a white layer over the
// screen). A card skeleton says to a reader that it is loading; the blocks themselves are only drawn.
import { cn } from "./cn.ts";
import { say } from "./words.ts";

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("bg-grey-50 block animate-pulse rounded-xs", className)} />;
}

/** A card while it loads: its title when the page knows it, and the shape of its body. */
export function CardSkeleton({ title, lines = 2, className }: { title?: string; lines?: number; className?: string }) {
  return (
    <section
      aria-busy="true"
      className={cn("border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-5", className)}
    >
      {title ? <h2 className="text-base font-bold">{title}</h2> : <Skeleton className="h-[18px] w-3/5" />}
      <span className="sr-only">{say("loading")}</span>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={i === 0 ? "h-9 w-2/5 rounded-xs" : "h-3.5 w-4/5"} />
      ))}
    </section>
  );
}

/**
 * A page while it loads (every loading.tsx of the logged area): the frame is already there, from the layout, so this
 * draws the title's place, one wide card first (what waits arrives first) and a row of cards in their shape.
 */
export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">{say("loading")}</span>
      <Skeleton className="h-9 w-64 max-w-full rounded-md" />
      <section className="border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6">
        <Skeleton className="h-[18px] w-48" />
        <Skeleton className="h-11 rounded-md" />
        <Skeleton className="h-11 rounded-md" />
      </section>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
        {Array.from({ length: cards }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
