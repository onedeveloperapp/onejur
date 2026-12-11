// Avisos, the operator's notices to every firm (parity OP-027; D13): the form that writes one, or corrects the one
// chosen in the list (?aviso=), and the notices with where each stands and how many people set it aside.
import { MegaphoneIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  operatorRefusals,
  operatorWords as t,
  readAnnouncements,
  type AnnouncementRow,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { withdrawAnnouncementAction } from "./actions.ts";
import { AnnouncementForm, type AnnouncementFormWords, type AnnouncementValues } from "./announcement-form.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("announce.title") };

const ZONE = "America/Sao_Paulo";
const WHEN = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, dateStyle: "short", timeStyle: "short" });
const PARTS = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE, dateStyle: "short", timeStyle: "short" });
/** An instant as the field takes it: the day and hour of Brasília. */
const typed = (at: Date | null) => (at ? PARTS.format(at).replace(" ", "T") : "");

const CODES = [
  "title_invalid",
  "body_invalid",
  "link_invalid",
  "starts_invalid",
  "ends_invalid",
  "announcement_withdrawn",
  "announcement_not_found",
] as const;
const TONE = { live: "success", waiting: "info", ended: "neutral", withdrawn: "neutral" } as const;

function formWords(editing: boolean): AnnouncementFormWords {
  return {
    title: t("announce.field_title"),
    body: t("announce.field_body"),
    bodyHint: t("announce.field_body_hint"),
    level: t("announce.field_level"),
    levels: (["info", "warning", "critical"] as const).map((level) => ({
      value: level,
      label: t(`announce.level.${level}`),
    })),
    link: t("announce.field_link"),
    linkHint: t("announce.field_link_hint"),
    starts: t("announce.field_starts"),
    startsHint: t("announce.field_starts_hint"),
    ends: t("announce.field_ends"),
    endsHint: t("announce.field_ends_hint"),
    save: editing ? t("announce.save") : t("announce.publish"),
    saving: t("announce.saving"),
    outcomes: { published: t("announce.published"), saved: t("announce.saved") },
    failed: t("error.failed"),
    errors: operatorRefusals([...CODES]),
  };
}

function valuesOf(one: AnnouncementRow | null): AnnouncementValues {
  return {
    id: one?.id ?? "",
    title: one?.title ?? "",
    body: one?.body ?? "",
    level: one?.level ?? "info",
    link: one?.link ?? "",
    starts: typed(one?.starts_at ?? null),
    ends: typed(one?.ends_at ?? null),
  };
}

function Row({ one }: { one: AnnouncementRow }) {
  const when = one.ends_at
    ? t("announce.from_to", { start: WHEN.format(one.starts_at), end: WHEN.format(one.ends_at) })
    : t("announce.from", { start: WHEN.format(one.starts_at) });
  const aside =
    one.dismissed === 0
      ? null
      : one.dismissed === 1
        ? t("announce.dismissed_one")
        : t("announce.dismissed", { count: one.dismissed });
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary font-semibold">{one.title}</span>
        <Chip tone={TONE[one.state]}>{t(`announce.state.${one.state}`)}</Chip>
        {one.level === "info" ? null : (
          <Chip tone={one.level === "critical" ? "error" : "warning"}>{t(`announce.level.${one.level}`)}</Chip>
        )}
      </div>
      {one.body ? <p className="text-text-secondary-dark text-sm whitespace-pre-line">{one.body}</p> : null}
      <p className="text-text-muted text-sm">{[when, aside].filter(Boolean).join(" · ")}</p>
      {one.state === "withdrawn" ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/admin/avisos?aviso=${one.id}`} className="text-primary text-sm font-semibold">
            {t("announce.change")}
          </Link>
          {one.state === "ended" ? null : (
            <ConfirmButton
              act={{
                key: `withdraw-${one.id}`,
                label: t("announce.withdraw"),
                title: t("announce.withdraw_title"),
                line: t("announce.withdraw_line"),
                confirm: t("announce.withdraw"),
                run: withdrawAnnouncementAction.bind(null, one.id),
              }}
              words={{
                back: t("announce.back"),
                confirm: t("announce.withdraw"),
                save: t("announce.save"),
                working: t("announce.working"),
                failed: t("error.failed"),
                errors: operatorRefusals([...CODES]),
              }}
            />
          )}
        </div>
      )}
    </li>
  );
}

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const claims = await currentClaims();
  const read = claims ? await readAnnouncements(claims).catch(() => null) : null;
  const header = <PageHeader title={t("announce.title")} hint={t("announce.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("announce.list")} what={t("announce.what")} />
      </>
    );
  }
  const { aviso } = await searchParams;
  const chosen = read.announcements.find((one) => one.id === aviso && one.state !== "withdrawn") ?? null;
  return (
    <>
      {header}
      <Card>
        <CardTitle
          icon={<MegaphoneIcon size={22} aria-hidden />}
          aside={
            chosen ? (
              <Link href="/admin/avisos" className="text-primary text-sm font-semibold">
                {t("announce.another")}
              </Link>
            ) : null
          }
        >
          {chosen ? t("announce.edit") : t("announce.new")}
        </CardTitle>
        <AnnouncementForm key={chosen?.id ?? "novo"} values={valuesOf(chosen)} words={formWords(chosen !== null)} />
      </Card>
      <Card>
        <CardTitle>{t("announce.list")}</CardTitle>
        {read.announcements.length === 0 ? (
          <EmptyState
            icon={<MegaphoneIcon size={32} aria-hidden />}
            title={t("announce.empty")}
            line={t("announce.empty_line")}
          />
        ) : (
          <ul className="flex flex-col">
            {read.announcements.map((one) => (
              <Row key={one.id} one={one} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
