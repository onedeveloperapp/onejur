// Every console of the operator while it loads, but those with a loading of their own: the console's frame stays, and
// the page is drawn in the shape the kit gives (its title, a wide card, a row of cards), never the page before it left
// standing as if the click did not take.
import { PageSkeleton } from "../../../ui/skeleton.tsx";

export default function Loading() {
  return <PageSkeleton cards={3} />;
}
