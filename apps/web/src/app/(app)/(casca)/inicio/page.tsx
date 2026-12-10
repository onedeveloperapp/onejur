// The home, for now (docs/temporario.json, inicio-prova-do-caminho): built with the kit, it says when the screen was
// last checked and what waits for the person, and draws itself again when another tab changes either. The real home
// is F7's, after the frame it already sits in.
import { Suspense } from "react";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { Card } from "../../../../ui/card.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { say } from "../../../../ui/words.ts";
import { WaitingBody, WaitingSkeleton } from "../espera/waiting-body.tsx";

export const metadata = { title: say("frame.menu.inicio") };

export default function Home() {
  return (
    <>
      <PageHeader title={say("frame.menu.inicio")} aside={<LiveLine words={liveWords()} />} />
      <Card>
        <Suspense fallback={<WaitingSkeleton />}>
          <WaitingBody notices={false} />
        </Suspense>
      </Card>
      <LiveTopics topics={["atencao"]} />
    </>
  );
}
