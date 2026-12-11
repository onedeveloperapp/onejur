// The home, for now (docs/temporario.json, inicio-prova-do-caminho): built with the kit, it says when the screen was
// last checked and what waits for the person, and draws itself again when another tab changes either. For who manages
// the firm account, "Deixe o escritório pronto" comes first (parity ID-028), and the list beside it leaves out what the
// card already says. The real home is F7's, after the frame it already sits in.
import { Suspense } from "react";
import { readSetupFacts } from "../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Card } from "../../../../ui/card.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { say } from "../../../../ui/words.ts";
import { WaitingBody, WaitingSkeleton } from "../espera/waiting-body.tsx";
import { READY_KINDS, ReadyCard } from "./ready-card.tsx";

export const metadata = { title: say("frame.menu.inicio") };

async function HomeBody() {
  const claims = await currentClaims();
  if (!claims) return null;
  // A setup that cannot be read leaves the card out; the list beside it then says every line, these included.
  const read = await readSetupFacts(claims).catch(() => null);
  const facts = read?.viewer.ok && read.facts?.manages ? read.facts : null;
  const lawyer = read?.viewer.firm_function === "socio" || read?.viewer.firm_function === "advogado";
  return (
    <>
      {facts ? <ReadyCard facts={facts} lawyer={lawyer} /> : null}
      <Card>
        <Suspense fallback={<WaitingSkeleton />}>
          <WaitingBody notices={false} leaveOut={facts ? READY_KINDS : []} />
        </Suspense>
      </Card>
    </>
  );
}

export default function Home() {
  return (
    <>
      <PageHeader title={say("frame.menu.inicio")} aside={<LiveLine words={liveWords()} />} />
      <Suspense
        fallback={
          <Card>
            <WaitingSkeleton />
          </Card>
        }
      >
        <HomeBody />
      </Suspense>
      <LiveTopics topics={["atencao", "configuracao", "equipe"]} />
    </>
  );
}
