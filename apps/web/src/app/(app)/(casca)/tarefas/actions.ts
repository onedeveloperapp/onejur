"use server";

// The acts of the tasks and the POPs (TR-027 to TR-039, TR-A03): each through the tasks' commands, which the database
// checks again, every page of the tasks read again after one, and the live mark `tarefas` moving the others' screens.
// The same acts serve the board, the case's Tasks card, the deadlines' proposals and the attendance's "Criar tarefa".
// The written procedure of a new POP goes through the documents' door (the purpose reading) and is read by OneJur.
import { revalidatePath } from "next/cache";
import { finishUpload, startUpload } from "../../../../domains/documentos/index.ts";
import {
  addTaskComment,
  applyPop,
  archivePop,
  declinePop,
  deleteTask,
  forgetPopFile,
  markTaskDone,
  moveTask,
  proposeTask,
  requestPopReading,
  saveChecklistItem,
  savePop,
  saveTask,
  saveTaskColumns,
  setCaseResponsible,
} from "../../../../domains/tarefas/index.ts";
import type { Outcome } from "../../../../ui/read-document.tsx";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/tarefas", "layout");
  revalidatePath("/casos", "layout");
  revalidatePath("/inicio");
  revalidatePath("/agenda");
  revalidatePath("/prazos");
  return { code: null };
}

export async function saveTaskAction(task: string, fields: Record<string, unknown>): Promise<Settled> {
  return settled(await saveTask({ task, fields }));
}

export async function createTaskAction(
  fields: Record<string, unknown>,
): Promise<{ task: string | null; code: string | null }> {
  const result = await saveTask({ task: null, fields });
  if (!result.ok) return { task: null, code: result.code };
  settled(result);
  return { task: result.data.task, code: null };
}

export async function moveTaskAction(task: string, column: string): Promise<Settled> {
  return settled(await moveTask({ task, column, before: null }));
}

/** The board's move: whether it was kept, so the card goes back when it was not. */
export async function boardMoveAction(task: string, column: string): Promise<boolean> {
  return (await moveTaskAction(task, column)).code === null;
}

export async function markTaskDoneAction(task: string, done: boolean): Promise<Settled> {
  return settled(await markTaskDone({ task, done }));
}

export async function deleteTaskAction(task: string): Promise<Settled> {
  return settled(await deleteTask({ task }));
}

export async function checklistAction(input: {
  task: string;
  item: string | null;
  text: string | null;
  done: boolean | null;
  remove: boolean;
}): Promise<Settled> {
  return settled(await saveChecklistItem(input));
}

export async function commentAction(task: string, body: string, mentions: string[]): Promise<Settled> {
  return settled(await addTaskComment({ task, body, mentions }));
}

export async function saveColumnsAction(
  columns: { id: string | null; name: string; stage: string }[],
): Promise<Settled> {
  return settled(await saveTaskColumns({ columns }));
}

export async function savePopAction(input: {
  pop: string | null;
  name: string;
  trigger: string;
  acts: string[];
  steps: unknown[];
  reading: string | null;
}): Promise<Settled> {
  return settled(await savePop(input));
}

export async function archivePopAction(pop: string, reason: string): Promise<Settled> {
  return settled(await archivePop({ pop, reason }));
}

export async function applyPopToDeadlineAction(pop: string, deadline: string): Promise<Settled> {
  return settled(await applyPop({ pop, case: null, deadline }));
}

export async function applyPopToCaseAction(
  pop: string,
  caseId: string,
): Promise<{ code: string | null; tasks?: number }> {
  const result = await applyPop({ pop, case: caseId, deadline: null });
  const done = settled(result);
  return result.ok ? { code: done.code, tasks: result.data.tasks } : done;
}

export async function declinePopAction(deadline: string): Promise<Settled> {
  return settled(await declinePop({ deadline }));
}

export async function caseResponsibleAction(caseId: string, person: string | null): Promise<Settled> {
  return settled(await setCaseResponsible({ case: caseId, person }));
}

export async function proposeTaskAction(
  conversation: string,
): Promise<{ proposal: string | null; code: string | null }> {
  const result = await proposeTask({ conversation });
  return result.ok ? { proposal: result.data.proposal, code: null } : { proposal: null, code: result.code };
}

// ---------- The firm's written procedure, read by OneJur (TR-033) ----------

export async function startPopFileAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<Outcome<{ fileId: string; uploadUrl: string }>> {
  const started = await startUpload({ purpose: "reading", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, data: { fileId: started.data.fileId, uploadUrl: started.data.uploadUrl } }
    : { ok: false, code: started.code };
}

export async function finishPopFileAction(fileId: string): Promise<Outcome<null>> {
  const finished = await finishUpload({ fileId });
  return finished.ok ? { ok: true, data: null } : { ok: false, code: finished.code };
}

export async function readPopFileAction(fileId: string): Promise<Outcome<{ reading: string | null }>> {
  const asked = await requestPopReading({ file: fileId });
  return asked.ok ? { ok: true, data: { reading: asked.data.reading } } : { ok: false, code: asked.code };
}

export async function forgetPopFileAction(fileId: string): Promise<Settled> {
  const result = await forgetPopFile({ file: fileId });
  return result.ok ? { code: null } : { code: result.code };
}
