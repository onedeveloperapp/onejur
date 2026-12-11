// Roteiros das áreas (parity ID-036, ID-A09): the scripts of the firm's own areas after the setup, where whoever
// manages the firm account corrects one, asks OneJur for a change, publishes it or takes it out of use, and anybody of
// the firm reads where each stands. The cards are the setup's own. The page follows the database (configuracao,
// equipe), so a script OneJur finishes writing shows at once.
import { identityWords as t, readFirmScripts } from "../../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { scriptsData } from "../../configurar/scripts-data.ts";
import { scriptsWords } from "../../configurar/setup-words.ts";
import { ScriptsIsland } from "./scripts-island.tsx";

export const metadata = { title: t("settings.scripts") };

export default async function ScriptsPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmScripts(claims).catch(() => null);
  const facts = read?.viewer.ok ? read.facts : null;
  return (
    <>
      <PageHeader title={t("settings.scripts")} hint={t("settings.scripts_hint")} />
      {read && facts ? (
        <ScriptsIsland data={scriptsData(facts, read.scripts)} words={scriptsWords()} />
      ) : (
        <CardFailed what={t("settings.scripts_what")} />
      )}
      <LiveTopics topics={["configuracao", "equipe"]} />
    </>
  );
}
