// O que o OneJur decide (parity IA-018, IA-019, IA-023): every decision OneJur takes in a case, by the stage of the
// case, then each module the firm has in a group of its own, each with how it is taken now, who chose and when, what
// OneJur does in it and whether it is a lawyer's own act. A partner, or who manages the firm account in a firm with
// no partner, changes a decision in the side panel ("Mudar"); everyone else reads how the firm works. The page
// follows the database: a choice made in another tab, or a hold of the platform, changes it with nobody reloading it.
import { RobotIcon, StackIcon } from "@phosphor-icons/react/ssr";
import { groupDecisions, iaHas, iaWords as t, readFirmAutonomy } from "../../../../../domains/ia/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { Decision } from "./autonomy-parts.tsx";

export const metadata = { title: t("autonomy.title") };

export default async function AutonomyPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmAutonomy(claims).catch(() => null);
  const header = <PageHeader title={t("autonomy.title")} hint={t("autonomy.hint")} />;
  if (!read?.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed title={t("autonomy.title")} what={t("autonomy.what")} />
      </>
    );
  }
  const canChange = read.decisions.some((d) => d.can_change);
  return (
    <>
      {header}
      {canChange ? null : <Notice tone="info">{t("autonomy.only_deciders")}</Notice>}
      {groupDecisions(read.decisions).map((group) => {
        const stage = `stage.${group.key}`;
        const title = group.module ?? (iaHas(stage) ? t(stage) : group.key);
        return (
          <Card key={group.module ? `modulo:${group.key}` : group.key}>
            <CardTitle icon={group.module ? <StackIcon size={22} aria-hidden /> : <RobotIcon size={22} aria-hidden />}>
              {title}
            </CardTitle>
            <ul className="flex flex-col gap-4">
              {group.decisions.map((decision) => (
                <Decision key={decision.key} decision={decision} />
              ))}
            </ul>
          </Card>
        );
      })}
      <LiveTopics topics={["autonomia"]} />
    </>
  );
}
