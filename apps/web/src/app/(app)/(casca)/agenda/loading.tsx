import { PageSkeleton } from "../../../../ui/skeleton.tsx";

// The menu opens the Agenda's month: its side column and its grid.
export default function Loading() {
  return <PageSkeleton shape="calendar" />;
}
