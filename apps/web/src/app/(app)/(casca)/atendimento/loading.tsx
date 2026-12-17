// The attendance while it loads (atendimento-30), in the page's shape: the title, the views and the bar, the list of
// conversations beside the conversation.
import { CardSkeleton, Skeleton } from "../../../../ui/skeleton.tsx";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full rounded-md" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-24 rounded-full" />
        <Skeleton className="h-9 w-36 rounded-full" />
        <Skeleton className="h-9 w-32 rounded-full" />
      </div>
      <Skeleton className="h-11 w-full max-w-xl rounded-md" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <CardSkeleton lines={6} />
        <CardSkeleton lines={4} className="hidden lg:flex" />
      </div>
    </div>
  );
}
