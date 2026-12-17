import { PageSkeleton } from "../../../../ui/skeleton.tsx";

// The publications: the reading, the views with the search, and the rows.
export default function Loading() {
  return <PageSkeleton shape="list" cards={0} />;
}
