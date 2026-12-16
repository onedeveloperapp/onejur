// The day opened beside the calendar (parity TR-042; the old DayPanel): each item whole, in the order of the day, with
// what it is, where it stands, its case and its lawsuit, whose it is, and the way to where it is worked: the case
// ("Abrir o caso"), the publications for a publication with no case, the conversation for a meeting with no case, a
// task's panel on the board (F11), a piece's panel on the Conteúdo's board (F12).
import { XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { buttonClass } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import { Drawer } from "../../../ui/drawer.tsx";
import type { AgendaPerson } from "./agenda-calendar.tsx";
import { type AgendaBand, type CalendarItem, itemCase } from "./calendars.ts";
import { bandWords, itemCaseLine, itemNotes, itemTitle, lookOf, type Word } from "./look.ts";

/** Where an item is worked: a task's or a piece's own panel, its case, else the publications, else its conversation. */
function whereTo(
  item: CalendarItem,
): { href: string; kind: "case" | "publications" | "conversation" | "task" | "content" } | null {
  if (item.source.kind === "task") return { href: `/tarefas?tarefa=${item.source.task.id}`, kind: "task" };
  if (item.source.kind === "content") {
    return { href: `/marketing/conteudo?peca=${item.source.piece.id}`, kind: "content" };
  }
  const { caseId } = itemCase(item);
  if (caseId) return { href: `/casos/${caseId}`, kind: "case" };
  if (item.source.kind === "publication") return { href: "/publicacoes", kind: "publications" };
  if (item.source.kind === "meeting" && item.source.meeting.conversationId) {
    return { href: `/atendimento?c=${item.source.meeting.conversationId}`, kind: "conversation" };
  }
  return null;
}

export function DayPanel({
  day,
  title,
  items,
  bands,
  people,
  w,
  onClose,
}: {
  day: string;
  title: string;
  items: readonly CalendarItem[];
  bands: readonly AgendaBand[];
  people: readonly AgendaPerson[];
  w: Word;
  onClose: () => void;
}) {
  const names = new Map(people.map((person) => [person.id, person.name]));
  return (
    <Drawer title={title} closeLabel={w("cal.close")} closeIcon={<XIcon size={20} aria-hidden />} onClose={onClose}>
      <div className="flex flex-col gap-3" data-day={day}>
        {bands.map((band) => (
          <p key={band.key} className="bg-grey-50 text-text-secondary-dark rounded-md px-3 py-2 text-sm">
            {bandWords(band, w)}
          </p>
        ))}
        {items.length === 0 ? (
          <p className="text-text-secondary-dark text-sm">{w("cal.day_empty")}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {items.map((item) => {
              const to = whereTo(item);
              const caseLine = itemCaseLine(item, w);
              const whose = item.people.map((id) => names.get(id)).filter((name): name is string => Boolean(name));
              const { isTest } = itemCase(item);
              return (
                <li
                  key={item.id}
                  className={cn("flex flex-col gap-1.5 rounded-lg border-l-4 px-3 py-2.5", lookOf(item).block)}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-text-primary font-semibold">{itemTitle(item, w)}</span>
                    {isTest ? (
                      <span className="bg-grey-50 text-text-secondary-dark rounded-full px-2 py-0.5 text-xs font-semibold">
                        {w("cal.test")}
                      </span>
                    ) : null}
                  </span>
                  {itemNotes(item, w).map((note) => (
                    <span key={note} className="text-text-secondary-dark text-sm">
                      {note}
                    </span>
                  ))}
                  {caseLine ? <span className="text-text-secondary-dark text-sm tabular-nums">{caseLine}</span> : null}
                  {whose.length > 0 ? (
                    <span className="text-text-muted text-sm">{w("cal.whose", { names: whose.join(", ") })}</span>
                  ) : null}
                  {to ? (
                    <Link href={to.href} className={buttonClass("outline", "sm", "self-start")}>
                      {w(`cal.open_${to.kind}`)}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Drawer>
  );
}
