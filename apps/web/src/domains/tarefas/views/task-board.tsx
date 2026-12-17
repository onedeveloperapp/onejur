"use client";

// The firm's board of tasks (parity TR-027, TR-029, TR-031; the canvas "Tarefas, cobrança e Equipe" of 2026-12-03): the
// kit's Board with the firm's columns, each card its title, whose it is, its day, where it came from, its checklist and
// its comments, opening its panel by the address (?tarefa=). A person moves a card by dragging it, by its grip on a
// phone or with "Mover para" in its menu; OneJur's own work is drawn in the primary's tint and never moves by hand; a
// task that waits for another still open never goes to a done column. A done column holds the tasks done in the last
// days the board was given, said under its title, with the way to every done task at its foot.
import { ChatCircleIcon, CheckSquareIcon, RobotIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Board, type BoardCard, type BoardWords } from "../../../ui/board.tsx";
import { cn } from "../../../ui/cn.ts";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { dueState, shortDay } from "./tasks.ts";
import type { TaskCard, TaskColumn } from "./types.ts";

export interface BoardCardWords {
  /** "Caso {number}" */
  case: string;
  nobody: string;
  one: string;
  late: string;
  today: string;
  /** "Espera outra tarefa" */
  waits: string;
  /** "Mostrar mais" or the like, kept for a column's foot. */
  more: string;
}

type Card = BoardCard & { task: TaskCard };

export function TaskBoard({
  label,
  columns,
  cards,
  today,
  hrefOf,
  move,
  words,
  cardWords,
  done,
}: {
  label: string;
  columns: TaskColumn[];
  cards: TaskCard[];
  today: string;
  /** The address of each task's panel, on this page. */
  hrefOf: Record<string, string>;
  /** Keeps a move (a server action); absent in a support visit, which only reads. */
  move?: (task: string, column: string) => Promise<boolean>;
  words: BoardWords;
  cardWords: BoardCardWords;
  /** A done column's line ("Feitas nos últimos 7 dias") and the link to every done task. */
  done?: { hint: string; all: { label: string; href: string } | null };
}) {
  const stageOf = new Map(columns.map((column) => [column.id, column.stage]));
  const boardCards: Card[] = cards.map((task) => ({
    id: task.id,
    column: task.column_id,
    label: task.title,
    locked: task.by_one,
    task,
  }));
  return (
    <Board<Card>
      label={label}
      columns={columns.map((column) => ({
        key: column.id,
        title: column.name,
        hint: column.stage === "done" ? done?.hint : undefined,
        count: cards.filter((card) => card.column_id === column.id).length,
      }))}
      cards={boardCards}
      move={move}
      accepts={(card, to) => !(card.task.waits_open && stageOf.get(to) === "done")}
      words={words}
      footer={(key) =>
        stageOf.get(key) === "done" && done?.all ? (
          <Link href={done.all.href} scroll={false} className="text-primary text-sm font-semibold">
            {done.all.label}
          </Link>
        ) : null
      }
      renderCard={(card) => <TaskTile task={card.task} today={today} href={hrefOf[card.id] ?? "#"} words={cardWords} />}
    />
  );
}

function TaskTile({
  task,
  today,
  href,
  words,
}: {
  task: TaskCard;
  today: string;
  href: string;
  words: BoardCardWords;
}) {
  const due = dueState(task, today);
  return (
    <div className="flex flex-col gap-2">
      <Link href={href} scroll={false} className="text-text-primary-dark text-sm font-semibold no-underline">
        {task.title}
      </Link>
      <span className="text-text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {task.by_one ? (
          <span className="text-text-primary inline-flex items-center gap-1 font-semibold">
            <RobotIcon size={14} aria-hidden />
            {words.one}
          </span>
        ) : (
          <span>{task.owner ?? words.nobody}</span>
        )}
        {task.due_on ? (
          <span
            className={cn("inline-flex items-center gap-1", due === "late" ? "text-text-primary font-semibold" : "")}
          >
            {due === "late" ? <span aria-hidden className="bg-error size-2 rounded-full" /> : null}
            {due === "late" ? words.late : due === "today" ? words.today : shortDay(task.due_on)}
            {due === "late" ? ` · ${shortDay(task.due_on)}` : ""}
          </span>
        ) : null}
        {task.case_number ? <span>{fillTemplate(words.case, { number: task.case_number })}</span> : null}
        {!task.case_number && task.conversation ? <span>{task.conversation}</span> : null}
        {task.checklist_total > 0 ? (
          <span className="inline-flex items-center gap-1">
            <CheckSquareIcon size={14} aria-hidden />
            {task.checklist_done}/{task.checklist_total}
          </span>
        ) : null}
        {task.comments > 0 ? (
          <span className="inline-flex items-center gap-1">
            <ChatCircleIcon size={14} aria-hidden />
            {task.comments}
          </span>
        ) : null}
        {task.waits_open ? <span>{words.waits}</span> : null}
      </span>
    </div>
  );
}
