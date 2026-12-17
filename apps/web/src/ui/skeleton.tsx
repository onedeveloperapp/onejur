// What a part shows while it loads (D2, approved: the skeleton in the card's shape, never a white layer over the
// screen). A card skeleton says to a reader that it is loading; the blocks themselves are only drawn, and stand still
// for who asks for less motion.
import { cn } from "./cn.ts";
import { say } from "./words.ts";

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("bg-grey-50 block animate-pulse rounded-xs motion-reduce:animate-none", className)}
    />
  );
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

const PAPER = "border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border";

/** Rows of a list: a name and a line under it, the state on the right. */
function Rows({ count }: { count: number }) {
  return (
    <section className={cn(PAPER, "gap-0 p-0")}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="border-grey-100 flex items-center gap-4 border-b px-5 py-4 last:border-b-0">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
      ))}
    </section>
  );
}

/**
 * The shape of the page that comes (the product rule "a page that is loading is drawn in its shape"): `cards`, one
 * wide card first (what waits arrives first) and a row of cards; `list`, its numbers, its bar and its rows; `record`,
 * its top and its cards in two columns; `split`, a list beside what is open of it; `board`, its columns; `calendar`, a
 * month's grid; `setup`, the steps beside the step's card.
 */
export type PageShape = "cards" | "list" | "record" | "split" | "board" | "calendar" | "setup";

/**
 * A page while it loads (every loading.tsx of the logged area): the frame is already there, from the layout, so this
 * draws the title's place and the page's own shape (`cards`, the number of cards, in the shapes that have a row).
 */
export function PageSkeleton({ cards = 3, shape = "cards" }: { cards?: number; shape?: PageShape }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">{say("loading")}</span>
      <Skeleton className="h-9 w-64 max-w-full rounded-md" />
      {shape === "cards" ? (
        <>
          <section className={cn(PAPER, "p-6")}>
            <Skeleton className="h-[18px] w-48" />
            <Skeleton className="h-11 rounded-md" />
            <Skeleton className="h-11 rounded-md" />
          </section>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            {Array.from({ length: cards }, (_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        </>
      ) : null}
      {shape === "list" ? (
        <>
          {cards > 0 ? (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
              {Array.from({ length: cards }, (_, i) => (
                <CardSkeleton key={i} lines={1} />
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-11 w-40 rounded-md" />
            <Skeleton className="h-11 min-w-48 flex-1 rounded-md" />
            <Skeleton className="h-11 w-28 rounded-md" />
          </div>
          <Rows count={6} />
        </>
      ) : null}
      {shape === "record" ? (
        <>
          <section className={cn(PAPER, "p-6")}>
            <div className="flex gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-2 flex-1 rounded-full" />
              ))}
            </div>
            <Skeleton className="h-11 rounded-md" />
          </section>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-4">
              <CardSkeleton lines={3} />
              <CardSkeleton lines={3} />
            </div>
            <div className="flex flex-col gap-4">
              <CardSkeleton />
              <CardSkeleton />
            </div>
          </div>
        </>
      ) : null}
      {shape === "split" ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Rows count={7} />
          <section className={cn(PAPER, "hidden p-6 md:flex")}>
            <Skeleton className="h-[18px] w-48" />
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className={cn("h-12 rounded-lg", i % 2 === 0 ? "w-3/5" : "ml-auto w-2/5")} />
            ))}
          </section>
        </div>
      ) : null}
      {shape === "board" ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-3">
          {Array.from({ length: Math.max(cards, 3) }, (_, i) => (
            <section key={i} className="bg-grey-50 flex min-h-40 flex-col gap-2 rounded-xl p-2">
              <Skeleton className="bg-background-paper m-1 h-4 w-24" />
              <Skeleton className="bg-background-paper h-20 rounded-xl" />
              <Skeleton className="bg-background-paper h-20 rounded-xl" />
            </section>
          ))}
        </div>
      ) : null}
      {shape === "calendar" ? (
        <section className={cn(PAPER, "p-4")}>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }, (_, i) => (
              <Skeleton key={i} className="h-16 rounded-md md:h-20" />
            ))}
          </div>
        </section>
      ) : null}
      {shape === "setup" ? (
        <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <div className="hidden flex-col gap-2 lg:flex">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-9 rounded-md" />
            ))}
          </div>
          <section className={cn(PAPER, "gap-5 p-6")}>
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-8 w-3/5" />
            <Skeleton className="h-11 rounded-md" />
            <Skeleton className="h-11 rounded-md" />
            <Skeleton className="ml-auto h-11 w-32 rounded-md" />
          </section>
        </div>
      ) : null}
    </div>
  );
}
