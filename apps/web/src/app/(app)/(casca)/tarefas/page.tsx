// The firm's tasks (parity TR-027 to TR-031; the canvas "Tarefas, cobrança e Equipe" approved on 2026-12-03): the board
// of the firm's columns for everyone of the firm (a support visit only reads), the view in the address (`?ver=all,
// mine, late, week, one`, one person `?pessoa=`, or nobody `?pessoa=ninguem`), the team's load (`?como=carga`: late, of
// the week, after it and in all by person and "Sem responsável", OneJur's own work nobody's load), the task opened by
// the address (`?tarefa=`, where the bell and the Hoje lead) in its panel, and the done ones on demand, 50 at a time
// (`?feitas=`). OneJur's work is on the board as OneJur's, never dragged. The page follows the firm's tasks by itself.
import { ClipboardTextIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { ColumnsButton, NewTaskButton, TaskBoard, TaskPanel } from "../../../../domains/tarefas/client.ts";
import {
  boardAddressOf,
  boardHref,
  readTaskBoard,
  readTaskDetail,
  readTaskLoad,
  readTasksDone,
  TASK_VIEWS,
  tarefasIslandWords,
  tarefasTemplate,
  tarefasWords as t,
  taskShortDay,
  type BoardAddress,
  type TaskBoard as Board,
} from "../../../../domains/tarefas/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { boardWords } from "../../../../ui/board-words.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import {
  boardMoveAction,
  checklistAction,
  commentAction,
  createTaskAction,
  deleteTaskAction,
  markTaskDoneAction,
  moveTaskAction,
  saveColumnsAction,
  saveTaskAction,
} from "./actions.ts";

export const metadata = { title: t("page.title") };

const PANEL_HEADS = ["panel.", "field.", "card.", "checklist.", "comments.", "history.", "error.", "new."];

function Views({ address, board }: { address: BoardAddress; board: Board }) {
  const chosen = address.load ? null : address.person ? null : address.view;
  return (
    <nav aria-label={t("views.label")} className="flex flex-wrap items-center gap-2">
      {TASK_VIEWS.map((view) => (
        <Link
          key={view}
          href={boardHref(address, { view, person: null, load: null, done: null, task: null })}
          aria-current={chosen === view ? "page" : undefined}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold no-underline",
            chosen === view ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100 text-text-primary",
          )}
        >
          {t(`views.${view}`)}
          <span className="text-text-muted tabular-nums">{board.counts[view]}</span>
        </Link>
      ))}
      <Link
        href={boardHref(address, { view: "all", person: "ninguem", load: null, done: null, task: null })}
        aria-current={address.person === "ninguem" && !address.load ? "page" : undefined}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold no-underline",
          address.person === "ninguem" && !address.load
            ? "border-primary bg-primary-tint text-text-primary"
            : "border-grey-100 text-text-primary",
        )}
      >
        {t("views.nobody")}
        <span className="text-text-muted tabular-nums">{board.counts.nobody}</span>
      </Link>
      <Link
        href={boardHref(address, { view: "all", person: null, load: "carga", done: null, task: null })}
        aria-current={address.load ? "page" : undefined}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold no-underline",
          address.load ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100 text-text-primary",
        )}
      >
        <UsersThreeIcon size={16} aria-hidden />
        {t("views.load")}
      </Link>
    </nav>
  );
}

async function Load({ address }: { address: BoardAddress }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTaskLoad(claims).catch(() => null);
  if (!read?.viewer.ok || !read.load || !read.board)
    return <CardFailed title={t("load.title")} what={t("load.what")} />;
  const rows = [
    ...read.load.people.map((person) => ({ key: person.id, name: person.name ?? t("field.no_name"), line: person })),
    { key: "ninguem", name: t("field.nobody"), line: read.load.nobody },
  ];
  return (
    <>
      <Views address={address} board={read.board} />
      <Card>
        <CardTitle icon={<UsersThreeIcon size={22} aria-hidden />} hint={t("load.hint")}>
          {t("load.title")}
        </CardTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-text-muted text-left text-xs">
                <th className="py-2 pr-4 font-semibold">{t("load.person")}</th>
                <th className="py-2 pr-4 text-right font-semibold">{t("load.late")}</th>
                <th className="py-2 pr-4 text-right font-semibold">{t("load.week")}</th>
                <th className="py-2 pr-4 text-right font-semibold">{t("load.later")}</th>
                <th className="py-2 text-right font-semibold">{t("load.total")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-grey-100 border-t">
                  <td className="py-2.5 pr-4">
                    <Link
                      className="text-text-primary font-semibold"
                      href={boardHref(address, { view: "all", person: row.key, load: null, done: null, task: null })}
                    >
                      {row.name}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      {row.line.late > 0 ? <span aria-hidden className="bg-error size-2 rounded-full" /> : null}
                      {row.line.late}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{row.line.week}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{row.line.later}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{row.line.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

async function Done({ address }: { address: BoardAddress }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const offset = address.done ?? 0;
  const read = await readTasksDone(claims, offset).catch(() => null);
  if (!read?.viewer.ok || !read.done) return <CardFailed title={t("done.title")} what={t("done.what")} />;
  return (
    <Card>
      <CardTitle icon={<ClipboardTextIcon size={22} aria-hidden />} aside={String(read.done.total)}>
        {t("done.title")}
      </CardTitle>
      {read.done.items.length === 0 ? (
        <p className="text-text-muted text-sm">{t("done.none")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {read.done.items.map((task) => (
            <li
              key={task.id}
              className="border-grey-100 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t py-2.5 first:border-t-0"
            >
              <Link
                className="text-text-primary text-sm font-semibold"
                href={boardHref(address, { task: task.id })}
                scroll={false}
              >
                {task.title}
              </Link>
              <span className="text-text-muted text-xs">
                {[
                  task.by_one ? t("card.one") : (task.owner ?? t("field.nobody")),
                  task.case_number ? t("card.case", { number: task.case_number }) : null,
                  task.due_on ? taskShortDay(task.due_on) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="flex flex-wrap gap-4 text-sm">
        {read.done.more ? (
          <Link className="text-primary font-semibold" href={boardHref(address, { done: offset + 50 })} scroll={false}>
            {t("done.more")}
          </Link>
        ) : null}
        <Link className="text-primary font-semibold" href={boardHref(address, { done: null })} scroll={false}>
          {t("done.hide")}
        </Link>
      </p>
    </Card>
  );
}

async function Panel({ address, readOnly }: { address: BoardAddress; readOnly: boolean }) {
  if (!address.task) return null;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTaskDetail(claims, address.task).catch(() => null);
  // A task that left the board (deleted, or of another firm) opens nothing: the board stays as it is.
  if (!read?.viewer.ok || !read.board || !read.task) return null;
  return (
    <TaskPanel
      task={read.task}
      columns={read.board.columns}
      people={read.board.people}
      closeHref={boardHref(address, { task: null })}
      readOnly={readOnly}
      words={tarefasIslandWords(PANEL_HEADS)}
      actions={{
        save: saveTaskAction,
        move: moveTaskAction,
        done: markTaskDoneAction,
        remove: deleteTaskAction,
        checklist: checklistAction,
        comment: commentAction,
      }}
    />
  );
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const address = boardAddressOf(params);
  // A task deleted from its panel comes back here said, above the board where it was (the mark leaves with any move).
  const removed = params.excluida === "1";
  const claims = await currentClaims();
  if (!claims) return null;
  const pops = (
    <ButtonLink href="/tarefas/pops" variant="text" size="sm">
      {t("page.pops")}
    </ButtonLink>
  );
  if (address.load) {
    return (
      <>
        <PageHeader title={t("page.title")} hint={t("page.hint")} aside={<LiveLine words={liveWords()} />} />
        <Load address={address} />
        <LiveTopics topics={["tarefas"]} />
      </>
    );
  }
  const read = await readTaskBoard(claims, address.view, address.person).catch(() => null);
  if (!read?.viewer.ok || !read.board) {
    return (
      <>
        <PageHeader title={t("page.title")} hint={t("page.hint")} />
        <CardFailed what={t("page.what")} />
      </>
    );
  }
  const board = read.board;
  const readOnly = Boolean(read.viewer.visit);
  const newTask = readOnly ? null : (
    <NewTaskButton
      label={t("page.new")}
      variant="primary"
      origin={{ kind: "internal" }}
      people={board.people}
      me={board.me}
      actions={{ create: createTaskAction }}
      words={tarefasIslandWords(PANEL_HEADS)}
    />
  );
  const header = (
    <PageHeader
      title={t("page.title")}
      hint={t("page.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          {pops}
          {board.decides && !readOnly ? (
            <ColumnsButton
              label={t("columns.open")}
              columns={board.columns}
              save={saveColumnsAction}
              words={tarefasIslandWords(["columns.", "panel.", "pops.up", "pops.down", "error."])}
            />
          ) : null}
          {newTask}
        </>
      }
    />
  );

  if (board.counts.all === 0 && board.done === 0) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            illustration="tarefas"
            layout="row"
            title={t("empty.title")}
            line={t("empty.line")}
            action={
              <ButtonLink href="/tarefas/pops" variant="outline" size="sm">
                {t("empty.pops")}
              </ButtonLink>
            }
          />
        </Card>
        <Panel address={address} readOnly={readOnly} />
        <LiveTopics topics={["tarefas"]} />
      </>
    );
  }

  const shownHref = Object.fromEntries(board.cards.map((card) => [card.id, boardHref(address, { task: card.id })]));
  const open = board.cards.filter((card) => card.done_at === null).length;
  const person =
    address.person && address.person !== "ninguem" ? board.people.find((p) => p.id === address.person) : null;
  return (
    <>
      {header}
      <Views address={address} board={board} />
      {removed ? (
        <p role="status" className="text-text-secondary-dark text-sm">
          {t("board.removed")}
        </p>
      ) : null}
      {person ? (
        <p className="text-text-secondary-dark text-sm">
          {t("views.of_person", { name: person.name ?? t("field.no_name"), count: board.counts.person })}{" "}
          <Link className="text-primary font-semibold" href={boardHref(address, { person: null })}>
            {t("views.everyone")}
          </Link>
        </p>
      ) : null}
      {board.cards.length === 0 ? (
        <Card>
          <EmptyState
            illustration="tarefas"
            layout="row"
            title={t("empty.view_title")}
            line={
              // The person's chip narrows the view: its empty state says so, never "no open task" of the whole board.
              address.person === "ninguem"
                ? t("empty.view.nobody")
                : person
                  ? t("empty.view.person", { name: person.name ?? t("field.no_name") })
                  : t(`empty.view.${address.view}`)
            }
          />
        </Card>
      ) : (
        <TaskBoard
          label={t("board.label")}
          columns={board.columns}
          cards={board.cards}
          today={board.today}
          hrefOf={shownHref}
          move={readOnly ? undefined : boardMoveAction}
          words={boardWords()}
          done={{
            hint: t("done.column_hint", { days: board.done_days }),
            all:
              board.done > 0 && address.done === null
                ? { label: t("done.show", { count: board.done }), href: boardHref(address, { done: 0 }) }
                : null,
          }}
          cardWords={{
            case: tarefasTemplate("card.case") ?? "",
            nobody: t("field.nobody"),
            one: t("card.one"),
            late: t("card.late"),
            today: t("card.today"),
            waits: t("card.waits"),
            more: t("done.more"),
          }}
        />
      )}
      {open >= board.shown_most ? (
        <p className="text-text-muted text-sm">{t("board.most", { count: board.shown_most })}</p>
      ) : null}
      {address.done === null ? null : <Done address={address} />}
      <Panel address={address} readOnly={readOnly} />
      <LiveTopics topics={["tarefas"]} />
    </>
  );
}
