// The firm's publications (parity TB-023, TB-024, TB-031, TB-043; docs/PLANO.md F6): what the DJEN published for the
// registrations at the bar of the firm's people, as a queue, never a table. What nobody triaged comes first, oldest
// first, each with the court's words (their start and end), what OneJur read of it (said as OneJur's, which may err)
// and the six answers a click away; then what owes an acknowledgement, the deadline publications that opened no
// deadline, what OneJur is still reading, the triaged and the cancelled. A search by the lawsuit's number from seven
// digits, kept out of the address. Below, where the reading of each registration stands, with "Ler o DJEN agora".
import { MagnifyingGlassIcon, NewspaperIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  courtDay,
  readFirmPublications,
  tribunaisWords as t,
  type FirmPublications,
  type PublicationView,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Button } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Field } from "../../../../ui/field.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import { ReadNow } from "./publication-acts.tsx";
import { PublicationItem, publicationActsWords } from "./publication-item.tsx";

export const metadata = { title: t("publications.title") };

const VIEWS: readonly PublicationView[] = ["triar", "ciencia", "sem_prazo", "lendo", "triadas", "canceladas"];
function countOf(p: FirmPublications, view: PublicationView): number {
  return view === "triadas" ? -1 : (p.counts[view as keyof FirmPublications["counts"]] ?? 0);
}

function Reading({ p }: { p: FirmPublications }) {
  return (
    <Card id="leitura">
      <CardTitle icon={<NewspaperIcon size={22} aria-hidden />} hint={t("publications.reading_hint")}>
        {t("publications.reading_title")}
      </CardTitle>
      {p.reading.length === 0 ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("publications.reading_none")}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {p.reading.map((r) => (
              <li key={r.registration} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-text-primary font-semibold">
                  {[r.person, `OAB/${r.uf} ${r.number}`].filter(Boolean).join(" · ")}
                </span>
                <span className="text-text-secondary-dark">
                  {r.through
                    ? t("publications.reading_through", { day: courtDay(r.through) })
                    : t("publications.reading_never")}
                </span>
                {r.failed ? <Chip tone="error">{t("publications.reading_failed")}</Chip> : null}
                {r.last_code === "djen_off" ? (
                  <span className="text-text-muted text-xs">{t("publications.reading_off")}</span>
                ) : null}
                {r.left_out > 0 ? (
                  <span className="text-text-muted text-xs">
                    {t("publications.reading_left_out", { count: r.left_out })}
                  </span>
                ) : null}
                {r.last_at ? <span className="text-text-muted text-xs">{shownDay(r.last_at)}</span> : null}
              </li>
            ))}
          </ul>
          {p.can_triage ? (
            <ReadNow
              words={{
                read: t("publications.read_now"),
                done: t("publications.read_now_done", { count: "{count}" }),
                working: t("publications.reading_asking"),
                failed: t("error.failed"),
              }}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

export default async function PublicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const view = VIEWS.find((v) => v === params.ver) ?? (params.ver === "leitura" ? "triar" : "triar");
  const search = typeof params.numero === "string" ? params.numero.replace(/\D/gu, "").slice(0, 20) : "";
  const header = <PageHeader title={t("publications.title")} hint={t("publications.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmPublications(claims, view, search.length >= 7 ? search : null).catch(() => null);
  const p = read?.publications;
  if (!read || !read.viewer.ok || !p) {
    return (
      <>
        {header}
        <CardFailed what={t("publications.title")} />
      </>
    );
  }
  const words = publicationActsWords();
  const total = Object.values(p.counts).reduce((sum, n) => sum + n, 0);
  const empty = (key: "triar" | "ciencia" | "sem_prazo" | "other") =>
    key === "other"
      ? { title: t("publications.empty_other_title"), line: t("publications.empty_other_line") }
      : {
          title: t(`publications.empty_${key}_title` as TribunaisKey),
          line: t(`publications.empty_${key}_line` as TribunaisKey),
        };
  const shown = empty(view === "triar" || view === "ciencia" || view === "sem_prazo" ? view : "other");
  return (
    <>
      {header}
      <nav aria-label={t("publications.title")} className="flex flex-wrap gap-2">
        {VIEWS.map((v) => {
          const n = countOf(p, v);
          return (
            <Link
              key={v}
              href={v === "triar" ? "/publicacoes" : `/publicacoes?ver=${v}`}
              aria-current={v === view ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold no-underline",
                v === view
                  ? "border-primary bg-primary-tint text-text-primary"
                  : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
              )}
            >
              {t(`publications.view.${v}` as TribunaisKey)}
              {n >= 0 ? <span className="text-text-muted font-normal">{n}</span> : null}
            </Link>
          );
        })}
      </nav>
      <form method="get" action="/publicacoes" className="flex flex-wrap items-end gap-3" role="search">
        {view !== "triar" ? <input type="hidden" name="ver" value={view} /> : null}
        <Field
          name="numero"
          label={t("publications.search")}
          hint={t("publications.search_hint")}
          inputMode="numeric"
          defaultValue={search}
          maxLength={25}
        />
        <Button type="submit" variant="outline">
          <MagnifyingGlassIcon size={18} aria-hidden />
          {t("publications.search_go")}
        </Button>
        {search ? (
          <Link className="text-primary text-sm font-semibold" href="/publicacoes">
            {t("publications.search_clear")}
          </Link>
        ) : null}
      </form>
      <Card>
        {p.items.length === 0 ? (
          total === 0 && p.reading.every((r) => !r.through) ? (
            <EmptyState
              icon={<NewspaperIcon size={32} />}
              title={t("publications.none_title")}
              line={t("publications.none_line")}
            />
          ) : (
            <EmptyState icon={<NewspaperIcon size={32} />} title={shown.title} line={shown.line} />
          )
        ) : (
          <ul className="flex flex-col">
            {p.items.map((item) => (
              <PublicationItem key={item.id} p={item} canTriage={p.can_triage} words={words} />
            ))}
          </ul>
        )}
      </Card>
      <Reading p={p} />
      <LiveTopics topics={["publicacoes", "prazos"]} />
    </>
  );
}
