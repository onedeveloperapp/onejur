// A case while it loads, in the case's own shape (the review of 2026-12-17, caso-31): the way back, the head with its
// number and chips, the top with two lines, the row of tabs and one card, so nothing jumps when the case arrives.
import { CardSkeleton, Skeleton } from "../../../../../ui/skeleton.tsx";
import { say } from "../../../../../ui/words.ts";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">{say("loading")}</span>
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-9 w-72 max-w-full rounded-md" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-7 w-24 rounded-full" />
        <Skeleton className="h-7 w-28 rounded-full" />
        <Skeleton className="h-4 w-48 self-center" />
      </div>
      <section className="border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6">
        <Skeleton className="h-[18px] w-48" />
        <Skeleton className="h-7 w-32 rounded-full" />
        <Skeleton className="h-11 rounded-md" />
        <Skeleton className="h-11 rounded-md" />
      </section>
      <div className="border-grey-100 flex gap-4 border-b pb-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-5 w-20" />
        ))}
      </div>
      <CardSkeleton lines={3} />
    </div>
  );
}
