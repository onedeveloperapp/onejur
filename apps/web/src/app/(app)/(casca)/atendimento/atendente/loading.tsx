// The attendant's page while it loads (atendimento-30), in the page's shape: the title, its head and its tabs, the
// tab's card.
import { CardSkeleton, Skeleton } from "../../../../../ui/skeleton.tsx";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full rounded-md" />
      <CardSkeleton lines={2} />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-20 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
        <Skeleton className="h-9 w-24 rounded-md" />
        <Skeleton className="h-9 w-24 rounded-md" />
      </div>
      <CardSkeleton lines={4} />
    </div>
  );
}
