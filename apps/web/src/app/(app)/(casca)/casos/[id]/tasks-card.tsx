// The case's Tasks card (parity TR-037; the Ação tab of the case): what asks somebody today or is past its day first,
// OneJur's own work on a line of its own (never the firm's task), then what comes and the latest done; who cares for
// the POPs the case may get by hand; and "Nova tarefa" of the case. Each task opens its panel on the board
// (`/tarefas?tarefa=`). Who answers for the case is said once, at the case's head (CaseResponsible, the review of
// 2026-12-17, caso-24), from the same read. Its own read: when it fails, only this card says so.
import { CheckSquareOffsetIcon, RobotIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { cache } from "react";
import { ApplyPopToCase, NewTaskButton, ResponsibleSelect } from "../../../../../domains/tarefas/client.ts";
import {
  dueState,
  readCaseTasks,
  tarefasIslandWords,
  tarefasWords as t,
  taskShortDay,
  type TaskCard,
} from "../../../../../domains/tarefas/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { applyPopToCaseAction, caseResponsibleAction, createTaskAction } from "../../tarefas/actions.ts";

const HEADS = ["panel.", "field.", "card.", "error.", "new.", "case.", "proposal.", "pops.pick"];

/** The case's tasks, read once per page: the card and the case's head both read them. */
const caseTasks = cache((claims: Claims, caseId: string) => readCaseTasks(claims, caseId).catch(() => null));

/** "Responde pelo caso: …", with "Trocar" for who may choose; the plain line otherwise, and nothing if the read failed. */
export async function CaseResponsible({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await caseTasks(claims, caseId);
  const tasks = read?.viewer.ok ? read.tasks : null;
  if (!tasks) return null;
  if (tasks.can_choose && !read?.viewer.visit) {
    return (
      <ResponsibleSelect
        caseId={caseId}
        value={tasks.responsible_id}
        name={tasks.responsible}
        people={tasks.people}
        choose={caseResponsibleAction}
        words={tarefasIslandWords(["case.", "field.", "error."])}
      />
    );
  }
  return (
    <span>{tasks.responsible ? t("case.responsible_is", { name: tasks.responsible }) : t("case.nobody_cares")}</span>
  );
}

function Line({ task, today }: { task: TaskCard; today: string }) {
  const due = dueState(task, today);
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-2.5 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-3">
      <Link className="text-text-primary text-sm font-semibold" href={`/tarefas?tarefa=${task.id}`}>
        {task.title}
      </Link>
      <span className="text-text-muted flex items-center gap-1.5 text-xs sm:ml-auto">
        {due === "late" ? <span aria-hidden className="bg-error size-2 rounded-full" /> : null}
        {[
          task.by_one ? t("card.one") : (task.owner ?? t("field.nobody")),
          task.due_on
            ? due === "late"
              ? t("card.late_on", { day: taskShortDay(task.due_on) })
              : due === "today"
                ? t("card.today")
                : taskShortDay(task.due_on)
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </li>
  );
}

export async function TasksCard({
  caseId,
  caseNumber,
  claims,
}: {
  caseId: string;
  caseNumber: number;
  claims: Claims;
}) {
  const read = await caseTasks(claims, caseId);
  if (!read?.viewer.ok) return <CardFailed title={t("case.title")} what={t("case.what")} />;
  const tasks = read.tasks;
  if (tasks === null) return null;
  const readOnly = Boolean(read.viewer.visit);
  const words = tarefasIslandWords(HEADS);
  const open = tasks.now.length + tasks.one.length + tasks.next.length;
  return (
    <Card id="tarefas">
      <CardTitle icon={<CheckSquareOffsetIcon size={22} aria-hidden />} hint={t("case.hint")} aside={String(open)}>
        {t("case.title")}
      </CardTitle>
      {tasks.now.length > 0 ? (
        <section className="flex flex-col gap-1" aria-label={t("case.now")}>
          <h3 className="text-text-primary-dark text-sm font-bold">{t("case.now")}</h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {tasks.now.map((task) => (
              <Line key={task.id} task={task} today={tasks.today} />
            ))}
          </ul>
        </section>
      ) : null}
      {tasks.one.length > 0 ? (
        <section className="bg-primary-tint flex flex-col gap-1 rounded-md px-3.5 py-3" aria-label={t("case.one")}>
          <h3 className="text-text-primary flex items-center gap-2 text-sm font-bold">
            <RobotIcon size={16} aria-hidden />
            {t("case.one")}
          </h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {tasks.one.map((task) => (
              <Line key={task.id} task={task} today={tasks.today} />
            ))}
          </ul>
        </section>
      ) : null}
      {tasks.next.length > 0 ? (
        <section className="flex flex-col gap-1" aria-label={t("case.next")}>
          <h3 className="text-text-primary-dark text-sm font-bold">{t("case.next")}</h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {tasks.next.map((task) => (
              <Line key={task.id} task={task} today={tasks.today} />
            ))}
          </ul>
        </section>
      ) : null}
      {open === 0 ? <p className="text-text-muted text-sm">{t("case.none")}</p> : null}
      {tasks.done.length > 0 ? (
        <section className="flex flex-col gap-1" aria-label={t("case.done")}>
          <h3 className="text-text-primary-dark text-sm font-bold">
            {t("case.done")} <span className="text-text-muted font-normal">{tasks.done_total}</span>
          </h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {tasks.done.map((task) => (
              <Line key={task.id} task={task} today={tasks.today} />
            ))}
          </ul>
        </section>
      ) : null}
      {readOnly ? null : (
        <div className="border-grey-100 flex flex-col gap-3 border-t pt-3">
          {tasks.pops.length > 0 ? (
            <ApplyPopToCase caseId={caseId} pops={tasks.pops} apply={applyPopToCaseAction} words={words} />
          ) : null}
          <div>
            <NewTaskButton
              label={t("page.new")}
              origin={{ kind: "case", id: caseId, number: caseNumber }}
              people={tasks.people}
              me={read.viewer.user_id ?? ""}
              actions={{ create: createTaskAction }}
              words={words}
            />
          </div>
        </div>
      )}
    </Card>
  );
}
