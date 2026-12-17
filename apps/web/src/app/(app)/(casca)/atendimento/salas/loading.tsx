// The team's rooms while they load (atendimento-30), in the page's shape: the title, the list of rooms beside the room.
import { CardSkeleton, Skeleton } from "../../../../../ui/skeleton.tsx";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full rounded-md" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={3} className="hidden lg:flex" />
      </div>
    </div>
  );
}
