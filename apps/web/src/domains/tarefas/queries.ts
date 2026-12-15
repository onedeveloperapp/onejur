// What the tasks' and the POPs' screens read (docs/PLANO.md F11; TR-027 to TR-039): one read per part, each in the
// page's own transaction with my_viewer, the database checking who reads (a person of the firm at aal2; a support visit
// only reads). A read never writes.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type {
  CaseTasks,
  ConversationTasks,
  DoneTasks,
  PopProposal,
  PopsPage,
  TaskBoard,
  TaskDetail,
  TaskLoad,
  TaskProposalView,
  TaskView,
  TodayTasks,
} from "./views/types.ts";

/** The board of a view (TR-027): its columns, the people, the counts and the open tasks. */
export async function readTaskBoard(
  claims: Claims,
  view: TaskView,
  person: string | null,
): Promise<{ viewer: Viewer; board: TaskBoard | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: TaskBoard | null }[]>`select api.task_board(${view}, ${person}) as v`] as const,
  );
  return { viewer, board: results[0][0]?.v ?? null };
}

/** The team's load (TR-027, ?como=carga) and the board's columns and counts, in one transaction. */
export async function readTaskLoad(
  claims: Claims,
): Promise<{ viewer: Viewer; load: TaskLoad | null; board: TaskBoard | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: TaskLoad | null }[]>`select api.task_load() as v`,
        tx<{ v: TaskBoard | null }[]>`select api.task_board('all', 'ninguem') as v`,
      ] as const,
  );
  return { viewer, load: results[0][0]?.v ?? null, board: results[1][0]?.v ?? null };
}

/** The done tasks, 50 at a time (TR-027). */
export async function readTasksDone(
  claims: Claims,
  offset: number,
): Promise<{ viewer: Viewer; done: DoneTasks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [tx<{ v: DoneTasks | null }[]>`select api.tasks_done(${Math.max(0, Math.trunc(offset))}::int) as v`] as const,
  );
  return { viewer, done: results[0][0]?.v ?? null };
}

/** One task for its panel (TR-030); null when it is not of the person's firm. */
export async function readTaskDetail(
  claims: Claims,
  taskId: string,
): Promise<{ viewer: Viewer; task: TaskDetail | null; board: TaskBoard | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: TaskDetail | null }[]>`select api.task_detail(${taskId}::uuid) as v`,
        tx<{ v: TaskBoard | null }[]>`select api.task_board('one', null) as v`,
      ] as const,
  );
  return { viewer, task: results[0][0]?.v ?? null, board: results[1][0]?.v ?? null };
}

/** The firm's POPs for their page (TR-032). */
export async function readPopsPage(claims: Claims): Promise<{ viewer: Viewer; page: PopsPage | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: PopsPage | null }[]>`select api.pops_page() as v`] as const,
  );
  return { viewer, page: results[0][0]?.v ?? null };
}

/** What OneJur proposes on confirmed deadlines (TR-034): for who works the deadlines, else null. */
export async function readPopProposals(
  claims: Claims,
  deadlineIds: readonly string[],
): Promise<{ viewer: Viewer; proposals: PopProposal[] | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [tx<{ v: PopProposal[] | null }[]>`select api.pop_proposals(${deadlineIds as string[]}::uuid[]) as v`] as const,
  );
  return { viewer, proposals: results[0][0]?.v ?? null };
}

/** The case's Tasks card (TR-037); null when the case is not of the person's firm. */
export async function readCaseTasks(
  claims: Claims,
  caseId: string,
): Promise<{ viewer: Viewer; tasks: CaseTasks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: CaseTasks | null }[]>`select api.case_tasks(${caseId}::uuid) as v`] as const,
  );
  return { viewer, tasks: results[0][0]?.v ?? null };
}

/** The open tasks of a conversation (TR-039: the contact's card lists them). */
export async function readConversationTasks(
  claims: Claims,
  conversationId: string,
): Promise<{ viewer: Viewer; tasks: ConversationTasks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [tx<{ v: ConversationTasks | null }[]>`select api.conversation_tasks(${conversationId}::uuid) as v`] as const,
  );
  return { viewer, tasks: results[0][0]?.v ?? null };
}

/** The Hoje's card "Tarefas de hoje" (TR-038). */
export async function readTodayTasks(claims: Claims): Promise<{ viewer: Viewer; today: TodayTasks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: TodayTasks | null }[]>`select api.my_tasks_today() as v`] as const,
  );
  return { viewer, today: results[0][0]?.v ?? null };
}

/** A task OneJur proposed from a conversation, as the panel waits for it (TR-A03): read by who asked only. */
export async function readTaskProposal(
  claims: Claims,
  proposalId: string,
): Promise<{ viewer: Viewer; proposal: TaskProposalView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: TaskProposalView | null }[]>`select api.task_proposal_view(${proposalId}::uuid) as v`] as const,
  );
  return { viewer, proposal: results[0][0]?.v ?? null };
}
