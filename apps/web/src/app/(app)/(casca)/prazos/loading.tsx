import { PageSkeleton } from "../../../../ui/skeleton.tsx";

// The deadlines: their views and their rows.
export default function Loading() {
  return <PageSkeleton shape="list" cards={0} />;
}
