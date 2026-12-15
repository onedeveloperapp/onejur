// The kinds of work of the tasks and the POPs (docs/PLANO.md 4.5, F11). Data only: read by the generator of
// ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // What OneJur does with a case just opened (parity TR-035, TR-036; 4.5, line 74): the firm's POP of a case opened put
    // in motion once per case and the firm's work of the area's script on the board. Enqueued by the commands that open
    // a case (api.open_case, the conversation's turn); the hourly net asks again a case of the last days that owes it.
    // Keyed by the case.
    kind: "work.pop_on_case_open",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_pop_on_case_open",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [30, 120, 600],
  },
  {
    // A POP put in motion by its event (a case opened, an admission, an exit: private.pop_apply_on): each step's day
    // counted by the rule tarefa-v1 over the court's calendar, and the run's tasks made at once. Keyed by the run.
    kind: "work.pop_apply",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_pop_apply",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [30, 120, 600],
  },
  {
    // A task proposed from a conversation (parity TR-A03; 4.5: "Criar tarefa" in a conversation), written by the firm's
    // AI (tarefas.conversa.proposta) while the person waits; only the proposal's row is written. Keyed by the proposal.
    kind: "work.task_from_conversation",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_task_from_conversation",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [10],
  },
];
