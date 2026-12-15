// The site's home (parity SP-001): the sales page of OneJur, whole title of its own and its own description. Static:
// the words are said at the build and the frame (the main action, D5) is read when its tag moves, never on a visit.
// Its four islands and the motion's stylesheet live beside it (`_inicio/`), as the contact's form does, so no other
// public page downloads them: the site's layout imports the domain's door, and what the door reached would go to all.
import type { Metadata } from "next";
import { HomeView, pageMetadata, readSiteFrame, siteWords as t } from "../../domains/site/index.ts";
import { RevealWatcher } from "./_inicio/reveal-watcher.tsx";
import { SourceRadar } from "./_inicio/source-radar.tsx";
import { StickyCta } from "./_inicio/sticky-cta.tsx";
import { TypingLine } from "./_inicio/typing-line.tsx";
import "./_inicio/home.css";

export const metadata: Metadata = pageMetadata({
  path: "/",
  title: t("home.meta.title"),
  description: t("home.meta.description"),
  absoluteTitle: true,
});

const ISLANDS = { RevealWatcher, SourceRadar, StickyCta, TypingLine };

export default async function Home() {
  const frame = await readSiteFrame();
  return <HomeView frame={frame} islands={ISLANDS} />;
}
