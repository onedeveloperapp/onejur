import { PageSkeleton } from "../../../../ui/skeleton.tsx";

export default function Loading() {
  return <PageSkeleton shape="list" cards={4} />;
}
