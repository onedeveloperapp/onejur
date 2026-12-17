import { PageSkeleton } from "../../../../ui/skeleton.tsx";

// The filing queue: a card per court's system, then the batches.
export default function Loading() {
  return <PageSkeleton cards={2} />;
}
