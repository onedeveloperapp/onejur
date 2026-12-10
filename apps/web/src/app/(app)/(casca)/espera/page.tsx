// What waits for the person, on a page of its own (docs/PLANO.md 4.6): where the bell leads when the address is opened
// by itself or on a phone; from a page of the logged area the bell opens the same list in the drawer.
import { Suspense } from "react";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { Card } from "../../../../ui/card.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { say } from "../../../../ui/words.ts";
import { WaitingBody, WaitingSkeleton } from "./waiting-body.tsx";

export const metadata = { title: say("waiting.title") };

export default function WaitingPage() {
  return (
    <>
      <PageHeader title={say("waiting.title")} hint={say("waiting.hint")} aside={<LiveLine words={liveWords()} />} />
      <Card>
        <Suspense fallback={<WaitingSkeleton />}>
          <WaitingBody />
        </Suspense>
      </Card>
      <LiveTopics topics={["atencao"]} />
    </>
  );
}
