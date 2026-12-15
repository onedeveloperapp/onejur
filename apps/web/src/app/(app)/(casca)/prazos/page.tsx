// The firm's deadlines (parity TB-037, TB-038, TB-046; docs/PLANO.md F6): what waits for a confirmation first; then
// the next ones by their day, the open ones past their day, those to be seen again, those being counted and the done
// ones. Each with the day it is kept to, the distance, the internal day and how the rule counted. The counts are those
// of the lists they name.
import { ClockIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  readFirmDeadlines,
  tribunaisWords as t,
  type DeadlineView,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { cn } from "../../../../ui/cn.ts";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { DeadlineItem, deadlineActsWords } from "./deadline-item.tsx";
import { popProposalsFor } from "../tarefas/proposals.tsx";

export const metadata = { title: t("deadlines.title") };

const VIEWS: readonly DeadlineView[] = ["confirmar", "proximos", "vencidos", "rever", "contando", "concluidos"];

export default async function DeadlinesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const asked = VIEWS.find((v) => v === params.ver) ?? null;
  const header = <PageHeader title={t("deadlines.title")} hint={t("deadlines.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  // With no view asked, what waits for a confirmation comes first when there is any.
  const first = await readFirmDeadlines(claims, asked ?? "confirmar").catch(() => null);
  const read =
    !asked && first?.deadlines && first.deadlines.counts.confirmar === 0
      ? await readFirmDeadlines(claims, "proximos").catch(() => null)
      : first;
  const d = read?.deadlines;
  if (!read || !read.viewer.ok || !d) {
    return (
      <>
        {header}
        <CardFailed what={t("deadlines.title")} />
      </>
    );
  }
  const view = d.view;
  const words = deadlineActsWords();
  // The POP OneJur proposes on each confirmed deadline still ahead (F11, TR-034).
  const proposals = await popProposalsFor(
    claims,
    d.items.filter((item) => item.status === "open").map((item) => item.id),
  );
  return (
    <>
      {header}
      <nav aria-label={t("deadlines.title")} className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={`/prazos?ver=${v}`}
            aria-current={v === view ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold no-underline",
              v === view
                ? "border-primary bg-primary-tint text-text-primary"
                : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
            )}
          >
            {t(`deadlines.view.${v}` as TribunaisKey)}
            <span className="text-text-muted font-normal">{d.counts[v]}</span>
          </Link>
        ))}
      </nav>
      <Card>
        {d.items.length === 0 ? (
          <EmptyState
            icon={<ClockIcon size={32} />}
            title={t(`deadlines.empty_${view}_title` as TribunaisKey)}
            line={t(`deadlines.empty_${view}_line` as TribunaisKey)}
          />
        ) : (
          <ul className="flex flex-col">
            {d.items.map((item) => (
              <DeadlineItem
                key={item.id}
                d={item}
                today={d.today}
                canConfirm={d.can_confirm}
                canWrite={d.can_write}
                words={words}
                proposal={proposals[item.id]}
              />
            ))}
          </ul>
        )}
      </Card>
      <LiveTopics topics={["prazos", "tarefas"]} />
    </>
  );
}
