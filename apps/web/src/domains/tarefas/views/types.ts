// The shapes the tasks' and the POPs' reads answer (packages/db/functions/api/task_*.sql, pop_*.sql): what the pages
// and the islands draw. Days are text (YYYY-MM-DD), never a Date at midnight.
import type { CourtCalendar, DeadlinePlace } from "@onejur/rules/deadlines";
import type { PopStep, PopTrigger, TaskStage } from "@onejur/rules/tarefa";

export interface TaskCard {
  id: string;
  title: string;
  column_id: string;
  position: number;
  owner_id: string | null;
  owner: string | null;
  by_one: boolean;
  one_work: "piece" | "notify_client" | null;
  due_on: string | null;
  origin: "case" | "conversation" | "internal";
  case_id: string | null;
  case_number: number | null;
  conversation_id: string | null;
  conversation: string | null;
  checklist_done: number;
  checklist_total: number;
  comments: number;
  waits_open: boolean;
  offset_code: string | null;
  step: number | null;
  pop: string | null;
  trigger: PopTrigger | null;
  deadline_id: string | null;
  done_at: string | null;
  updated_at: string;
}

export interface TaskColumn {
  id: string;
  name: string;
  stage: TaskStage;
  position: number;
}

export interface FirmPerson {
  id: string;
  name: string | null;
  function?: "socio" | "advogado" | "controladoria" | "atendimento";
}

export const TASK_VIEWS = ["all", "mine", "late", "week", "one"] as const;
export type TaskView = (typeof TASK_VIEWS)[number];

export interface TaskBoard {
  today: string;
  me: string;
  decides: boolean;
  columns: TaskColumn[];
  people: FirmPerson[];
  counts: Record<TaskView | "nobody" | "person", number>;
  done: number;
  shown_most: number;
  /** How many days a done task stays in its done column. */
  done_days: number;
  cards: TaskCard[];
}

export interface LoadLine {
  late: number;
  week: number;
  later: number;
  total: number;
}

export interface TaskLoad {
  people: (FirmPerson & LoadLine)[];
  nobody: LoadLine;
}

export interface DoneTasks {
  total: number;
  more: boolean;
  items: TaskCard[];
}

export interface TaskEvent {
  kind: string;
  at: string;
  actor_type: "person" | "support" | "system" | "ai" | "client";
  actor: string | null;
  detail: Record<string, unknown>;
}

export interface TaskComment {
  id: string;
  body: string;
  at: string;
  mine: boolean;
  author: string | null;
  mentions: (string | null)[];
}

export interface TaskDetail extends Omit<TaskCard, "comments"> {
  notes: string | null;
  one_message: string | null;
  stage: TaskStage | null;
  created_at: string;
  created_by: string | null;
  can_delete: boolean;
  waits_for: { id: string; title: string; done: boolean } | null;
  deadline: { id: string; title: string; due_on: string | null } | null;
  checklist: { id: string; text: string; done: boolean }[];
  comments: TaskComment[];
  events: TaskEvent[];
}

export interface PopRow {
  id: string;
  name: string;
  trigger: PopTrigger;
  acts: string[];
  steps: PopStep[];
  archived_at: string | null;
  archive_reason: string | null;
  updated_at: string;
  runs: number;
  cases: number;
}

export interface PopsPage {
  can_edit: boolean;
  pops: PopRow[];
  acts: { slug: string; name: string }[];
  people: FirmPerson[];
}

/** Where a POP's days are counted: the shape of the rule's place and calendar. */
export interface PopPlace {
  place: DeadlinePlace;
  calendar: CourtCalendar;
}

export interface PopProposal extends PopPlace {
  deadline_id: string;
  case_id: string;
  starts_on: string;
  ends_on: string;
  today: string;
  pop: { id: string; name: string; steps: PopStep[] };
  owners: { owner: string | null; by_one: boolean; one_work: string | null; name: string | null }[];
}

export interface CaseTasks {
  today: string;
  responsible_id: string | null;
  responsible: string | null;
  can_choose: boolean;
  people: FirmPerson[];
  now: TaskCard[];
  one: TaskCard[];
  next: TaskCard[];
  done: TaskCard[];
  done_total: number;
  pops: { id: string; name: string; trigger: PopTrigger; steps: number }[];
}

export interface ConversationTasks {
  count: number;
  items: TaskCard[];
}

export interface TodayTasks {
  count: number;
  items: TaskCard[];
  /** Open tasks of nobody, for who decides for the firm; null for anybody else. */
  nobody: number | null;
}

export interface TaskProposalView {
  status: "waiting" | "done" | "failed";
  result: { title: string; notes: string; dueOn: string; checklist: string[] } | null;
  code: string | null;
  conversation_id: string;
}
