// Roteiros das áreas (parity ID-036, ID-A09): the scripts of the firm's own areas after the setup, where whoever
// manages the firm account corrects one, asks OneJur for a change, publishes it or takes it out of use, and anybody of
// the firm reads where each stands. The cards are the setup's own. While OneJur waits to write them, the page says what
// it waits for, whose it is and the step that gives it (atendimento-7): how the firm works, or its profile approved.
// The page follows the database (configuracao, equipe), so a script OneJur finishes writing shows at once.
import { ChatTextIcon } from "@phosphor-icons/react/ssr";
import { atendimentoWords as w } from "../../../../../domains/atendimento/index.ts";
import { identityWords as t, readFirmScripts, type SetupFacts } from "../../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { scriptsData } from "../../configurar/scripts-data.ts";
import { scriptsWords } from "../../configurar/setup-words.ts";
import { ScriptsIsland } from "./scripts-island.tsx";

export const metadata = { title: t("settings.scripts") };

/** What OneJur waits for before it writes the scripts, with the step that gives it to who can, or null. */
function Waits({ facts }: { facts: SetupFacts }) {
  if (facts.scripts_state !== "waits_profile") return null;
  const operation = !facts.operation?.answered_at;
  const writing = !operation && facts.profile_state === "writing";
  const go = operation
    ? { href: "/configurar?passo=operacao", words: w("attendant.hold.operation_go") }
    : { href: "/configurar?passo=perfil", words: w("attendant.hold.profile_go") };
  return (
    <Card>
      <EmptyState
        icon={<ChatTextIcon size={32} />}
        title={w("scripts.waits_title")}
        line={
          operation
            ? w("scripts.waits_operation")
            : writing
              ? w("scripts.waits_profile_writing")
              : w("scripts.waits_profile")
        }
        action={
          writing ? null : facts.manages ? (
            <ButtonLink href={go.href} variant="outline" size="sm">
              {go.words}
            </ButtonLink>
          ) : (
            <p className="text-text-secondary-dark m-0 text-sm">{w("attendant.hold.manager_says")}</p>
          )
        }
      />
    </Card>
  );
}

export default async function ScriptsPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmScripts(claims).catch(() => null);
  const facts = read?.viewer.ok ? read.facts : null;
  return (
    <>
      <PageHeader title={t("settings.scripts")} hint={t("settings.scripts_hint")} />
      {read && facts ? (
        facts.scripts_state === "waits_profile" ? (
          <Waits facts={facts} />
        ) : (
          <ScriptsIsland data={scriptsData(facts, read.scripts)} words={scriptsWords()} />
        )
      ) : (
        <CardFailed what={t("settings.scripts_what")} />
      )}
      <LiveTopics topics={["configuracao", "equipe"]} />
    </>
  );
}
