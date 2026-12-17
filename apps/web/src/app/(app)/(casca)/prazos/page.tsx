// The firm's deadlines (parity TB-037, TB-038, TB-046; docs/PLANO.md F6): first the publications triaged as a deadline
// that no deadline came from (#sem-prazo), each with "Contar o prazo" on its case or "Não abre prazo"; then what waits
// for a confirmation; the next ones by their day, the open ones past their day, those to be seen again, those being
// counted and the done ones. Each with its facts under their names, the internal day marked when it is today or past,
// and how the rule counted behind the "i" of its fatal day. The counts are those of the lists they name; a list that
// holds more than it shows says so and shows more. What an act came to is said above the list, where it stays once the
// deadline moved to another view, with "Desfazer" for one said done.
import { ClockIcon, NewspaperIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  DEADLINES_MOST,
  readFirmDeadlines,
  readFirmPublications,
  tribunaisWords as t,
  type DeadlineView,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { PublicationItem, publicationActsWords } from "../publicacoes/publication-item.tsx";
import { DeadlineItem, deadlineActsWords } from "./deadline-item.tsx";
import { DeadlineOutcomeProvider } from "./outcome.tsx";
import { popProposalsFor } from "../tarefas/proposals.tsx";

export const metadata = { title: t("deadlines.title") };

const VIEWS: readonly DeadlineView[] = ["confirmar", "proximos", "vencidos", "rever", "contando", "concluidos"];
/** A page reads this many more each time the person asks for more. */
const STEP = 100;

export default async function DeadlinesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const asked = VIEWS.find((v) => v === params.ver) ?? null;
  const more = Number.parseInt(typeof params.ate === "string" ? params.ate : "", 10);
  const limit = Number.isInteger(more) ? Math.min(Math.max(more, STEP), DEADLINES_MOST) : STEP;
  const header = <PageHeader title={t("deadlines.title")} hint={t("deadlines.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  // With no view asked, what waits for a confirmation comes first when there is any.
  const [first, owing] = await Promise.all([
    readFirmDeadlines(claims, asked ?? "confirmar", limit).catch(() => null),
    readFirmPublications(claims, "sem_prazo", null).catch(() => null),
  ]);
  const read =
    !asked && first?.deadlines && first.deadlines.counts.confirmar === 0
      ? await readFirmDeadlines(claims, "proximos", limit).catch(() => null)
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
  const noDeadline = owing?.publications?.items ?? [];
  const total = d.counts[view];
  const shortOf = d.items.length < total;
  return (
    <>
      {header}
      {noDeadline.length > 0 && owing?.publications ? (
        <Card id="sem-prazo">
          <CardTitle icon={<NewspaperIcon size={22} aria-hidden />} hint={t("deadlines.no_deadline_hint")}>
            {t("deadlines.no_deadline_title")}
          </CardTitle>
          <ul className="flex flex-col">
            {noDeadline.map((item) => (
              <PublicationItem
                key={item.id}
                p={item}
                canTriage={owing.publications?.can_triage ?? false}
                words={publicationActsWords()}
              />
            ))}
          </ul>
        </Card>
      ) : null}
      <DeadlineOutcomeProvider
        words={{
          undo: t("deadline.undo"),
          undone: t("deadline.undone"),
          undoing: t("acts.reopening"),
          failed: t("error.failed"),
        }}
      >
        <nav aria-label={t("deadlines.title")} className="flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <Link
              key={v}
              href={`/prazos?ver=${v}`}
              aria-current={v === view ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1 text-sm font-semibold no-underline",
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
              action={
                view === "proximos" ? (
                  <ButtonLink href="/publicacoes" variant="outline" size="sm">
                    {t("deadlines.empty_go")}
                  </ButtonLink>
                ) : undefined
              }
            />
          ) : (
            <>
              {shortOf ? (
                <p className="text-text-muted m-0 text-sm">
                  {t("deadlines.showing", { shown: d.items.length, total })}
                </p>
              ) : null}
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
              {shortOf ? (
                limit < DEADLINES_MOST ? (
                  <span>
                    <ButtonLink
                      href={`/prazos?ver=${view}&ate=${limit + STEP}`}
                      variant="outline"
                      size="sm"
                      scroll={false}
                    >
                      {t("deadlines.more", { count: Math.min(STEP, total - d.items.length) })}
                    </ButtonLink>
                  </span>
                ) : (
                  <p className="text-text-muted m-0 text-sm">
                    {t("deadlines.showing_most", { shown: d.items.length, total })}
                  </p>
                )
              ) : null}
            </>
          )}
        </Card>
      </DeadlineOutcomeProvider>
      <LiveTopics topics={["prazos", "tarefas", "publicacoes"]} />
    </>
  );
}
