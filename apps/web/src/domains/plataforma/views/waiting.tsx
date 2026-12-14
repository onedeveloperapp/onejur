// What waits for the person (docs/PLANO.md 4.2 and 4.6), in the drawer the bell opens and on its own page: their lines
// of attention, the one due first on top, and the latest notices of their bell. The words come from each domain's
// catalog by message_key; a line whose words are missing is still counted and still listed, in general words, so the
// list never disagrees with the bell's count. The lines go in four groups (parity TR-004, TR-012): late, today and the
// next days, what OneJur needs of the person, and "Para conferir", shown and never counted.
import { TrayIcon } from "@phosphor-icons/react/ssr";
import { message } from "../../../infra/messages.ts";
import { AttentionList, type AttentionItem } from "../../../ui/attention-list.tsx";
import { CardTitle } from "../../../ui/card.tsx";
import { EmptyState } from "../../../ui/empty-state.tsx";
import { IconByName } from "../../../ui/icons-by-name.tsx";
import { daysFromToday, shortDay } from "../../../ui/time.ts";
import type { Tone } from "../../../ui/tone.ts";
import { ago, say } from "../../../ui/words.ts";
import type { AttentionRow, BellRow } from "../queries.ts";
import { t } from "./words.ts";

function due(row: AttentionRow, now: Date): { due?: AttentionItem["due"]; tone: Tone } {
  if (row.late_at && row.late_at.getTime() <= now.getTime()) {
    return { due: { label: say("day.late"), late: true }, tone: "error" };
  }
  if (!row.due_at) return { tone: "primary" };
  const days = daysFromToday(row.due_at, now);
  if (days < 0) return { due: { label: say("day.late"), late: true }, tone: "error" };
  if (days === 0) return { due: { label: say("day.today") }, tone: "warning" };
  if (days === 1) return { due: { label: say("day.tomorrow") }, tone: "warning" };
  return { due: { label: shortDay(row.due_at) }, tone: "primary" };
}

/** The address a line opens: the page its kind names, else its case. */
function placeOf(row: AttentionRow): string | undefined {
  if (row.place && /^\/(?!\/)/u.test(row.place)) return row.place;
  return row.case_id ? `/casos/${row.case_id}` : undefined;
}

export function attentionItems(rows: readonly AttentionRow[], now = new Date()): AttentionItem[] {
  return rows.map((row) => {
    const { due: when, tone } = due(row, now);
    return {
      id: row.id,
      title: message(row.message_key, row.detail) ?? t("waiting.unknown"),
      line: ago(row.since, now),
      due: when,
      href: placeOf(row),
      tone,
      icon: <IconByName name={row.icon} />,
    };
  });
}

/** A notice's link, only when it is a path of the app: never an address outside it. */
function safeLink(link: string | null): string | undefined {
  return link && /^\/(?!\/)/u.test(link) ? link : undefined;
}

export function noticeItems(rows: readonly BellRow[], now = new Date()): AttentionItem[] {
  return rows.map((row) => ({
    id: `n${row.id}`,
    title: message(row.message_key, row.params) ?? t("waiting.notice_unknown"),
    line: row.is_new ? `${ago(row.created_at, now)} · ${t("waiting.new")}` : ago(row.created_at, now),
    href: safeLink(row.link),
    tone: row.is_new ? "primary" : "neutral",
  }));
}

export type WaitingGroup = "late" | "today" | "one" | "review";

/** How many days ahead a line due counts as "Hoje e próximos dias". */
const AHEAD_DAYS = 7;

/** The group of each line (TR-004): never counted is "Para conferir"; then past its time; then due soon; then the rest. */
export function attentionGroups(
  rows: readonly AttentionRow[],
  now = new Date(),
): { group: WaitingGroup; rows: AttentionRow[] }[] {
  const groups: Record<WaitingGroup, AttentionRow[]> = { late: [], today: [], one: [], review: [] };
  for (const row of rows) {
    if (row.counts === false) groups.review.push(row);
    else if (
      (row.late_at && row.late_at.getTime() <= now.getTime()) ||
      (row.due_at && daysFromToday(row.due_at, now) < 0)
    )
      groups.late.push(row);
    else if (row.due_at && daysFromToday(row.due_at, now) <= AHEAD_DAYS) groups.today.push(row);
    else groups.one.push(row);
  }
  return (["late", "today", "one", "review"] as const)
    .map((group) => ({ group, rows: groups[group] }))
    .filter((entry) => entry.rows.length > 0);
}

export function Waiting({
  attention,
  bell,
  decisions,
}: {
  attention: readonly AttentionRow[];
  bell: readonly BellRow[];
  /** Where all the decisions of the firm are, for who reviews many in a row (TR-012, TR-047). */
  decisions?: string;
}) {
  const now = new Date();
  const counted = attention.filter((row) => row.counts !== false).length;
  const groups = attentionGroups(attention, now);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <CardTitle aside={counted > 0 ? String(counted) : undefined}>{t("waiting.attention")}</CardTitle>
        {groups.map((entry) => (
          <div key={entry.group} className="flex flex-col gap-1">
            <span className="text-text-muted flex items-center gap-2 text-sm font-bold">
              {entry.group === "late" ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
              {t(`waiting.group.${entry.group}`)}
            </span>
            {entry.group === "review" ? (
              <span className="text-text-muted text-xs">{t("waiting.review_hint")}</span>
            ) : null}
            <AttentionList items={attentionItems(entry.rows, now)} />
          </div>
        ))}
        {decisions ? (
          <a className="text-primary self-start text-sm font-semibold" href={decisions}>
            {t("waiting.decisions")}
          </a>
        ) : null}
        {attention.length > 0 ? null : (
          <EmptyState
            className="py-3"
            icon={<TrayIcon size={36} />}
            title={t("waiting.empty_title")}
            line={t("waiting.empty_line")}
          />
        )}
      </section>
      {bell.length > 0 ? (
        <section className="flex flex-col gap-1">
          <CardTitle>{t("waiting.notices")}</CardTitle>
          <AttentionList items={noticeItems(bell, now)} />
        </section>
      ) : null}
    </div>
  );
}
