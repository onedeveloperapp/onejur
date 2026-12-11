// O que o OneJur decide (parity IA-018, IA-019, IA-023): every decision OneJur takes in a case, by the stage of the
// case, then each module the firm has in a group of its own, each with how it is taken now, who chose and when, what
// OneJur does in it and whether it is a lawyer's own act. A partner, or who manages the firm account in a firm with
// no partner, changes a decision in the side panel ("Mudar"); everyone else reads how the firm works. The page
// follows the database: a choice made in another tab, or a hold of the platform, changes it with nobody reloading it.
import { RobotIcon, StackIcon } from "@phosphor-icons/react/ssr";
import {
  groupDecisions,
  iaHas,
  iaWords as t,
  readFirmAutonomy,
  type AutonomyMode,
  type AutonomyRow,
} from "../../../../../domains/ia/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { InfoHint } from "../../../../../ui/info-hint.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { chosenLine, decisionWords, nowLine } from "./autonomy-parts.tsx";

export const metadata = { title: t("autonomy.title") };

const TONE: Record<AutonomyMode, Tone> = { auto: "success", sampled: "info", approval: "primary" };

function Decision({ decision }: { decision: AutonomyRow }) {
  const words = decisionWords(decision.key);
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h3 className="text-text-primary text-base font-bold">{words.title}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={TONE[decision.mode]}>{nowLine(decision)}</Chip>
            {decision.lawyer_act ? (
              <span className="inline-flex items-center gap-1">
                <Chip>{t("autonomy.lawyer_act")}</Chip>
                <InfoHint
                  text={t("autonomy.lawyer_act_hint")}
                  openLabel={t("autonomy.info_open")}
                  closeLabel={t("autonomy.info_close")}
                />
              </span>
            ) : null}
          </div>
          <p className="text-text-muted text-sm">{chosenLine(decision)}</p>
        </div>
        {decision.can_change ? (
          <ButtonLink href={`/settings/autonomia/${decision.key}`} variant="outline" size="sm" className="shrink-0">
            {t("autonomy.change")}
          </ButtonLink>
        ) : null}
      </div>
      {decision.held ? <Notice tone="warning">{t("autonomy.held")}</Notice> : null}
      {words.body ? (
        <details className="group text-sm">
          <summary className="text-primary-strong w-fit cursor-pointer font-semibold">{t("autonomy.how")}</summary>
          <p className="text-text-secondary-dark mt-1.5">{words.body}</p>
        </details>
      ) : null}
    </li>
  );
}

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
