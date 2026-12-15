// The tasks of a conversation, for the attendance's screen (parity TR-039, TR-A03): "Criar tarefa" opens the panel of a
// new task with the conversation as its origin and its name, OneJur proposing it first (the title, the notes, a day the
// conversation said and its steps, saying it may err), a person applying it; and the contact's card lists the
// conversation's open tasks, each opening its panel on the board. The attendance's page mounts this piece where its
// contact's card is (the attendance itself is F4's): `<ConversationTasks conversationId={...} name={...} />`. Its own
// read: when it fails, only this piece says so.
import { CheckSquareOffsetIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { NewTaskButton } from "../../../../domains/tarefas/client.ts";
import {
  readConversationTasks,
  readTaskBoard,
  tarefasIslandWords,
  tarefasWords as t,
  taskShortDay,
} from "../../../../domains/tarefas/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { createTaskAction, proposeTaskAction } from "./actions.ts";

export async function ConversationTasks({ conversationId, name }: { conversationId: string; name: string | null }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const [tasks, board] = await Promise.all([
    readConversationTasks(claims, conversationId).catch(() => null),
    readTaskBoard(claims, "one", null).catch(() => null),
  ]);
  if (!tasks?.viewer.ok || !tasks.tasks || !board?.board) {
    return <CardFailed title={t("conversation.title")} what={t("conversation.what")} className="border-0 p-0" />;
  }
  const readOnly = Boolean(tasks.viewer.visit);
  return (
    <section className="flex flex-col gap-2" aria-label={t("conversation.title")}>
      <h3 className="text-text-primary-dark flex items-center gap-2 text-sm font-bold">
        <CheckSquareOffsetIcon size={18} aria-hidden />
        {t("conversation.title")}
        <span className="text-text-muted font-normal">{tasks.tasks.count}</span>
      </h3>
      {tasks.tasks.items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
          {tasks.tasks.items.map((task) => (
            <li key={task.id} className="flex items-baseline justify-between gap-3">
              <Link className="text-text-primary min-w-0 truncate" href={`/tarefas?tarefa=${task.id}`}>
                {task.title}
              </Link>
              <span className="text-text-muted shrink-0 text-xs">
                {[task.owner ?? t("field.nobody"), task.due_on ? taskShortDay(task.due_on) : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-muted text-sm">{t("conversation.none")}</p>
      )}
      {readOnly ? null : (
        <div>
          <NewTaskButton
            label={t("conversation.create")}
            origin={{ kind: "conversation", id: conversationId, name }}
            people={board.board.people}
            me={board.board.me}
            actions={{ create: createTaskAction, propose: proposeTaskAction }}
            words={tarefasIslandWords(["panel.", "field.", "card.", "error.", "new."])}
          />
        </div>
      )}
    </section>
  );
}
