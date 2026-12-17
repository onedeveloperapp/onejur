"use client";

// A new task (parity TR-030, TR-039, TR-A03), in a panel: on the board (the firm's own), on a case (of that case) and on
// a conversation ("Criar tarefa", with the conversation's name and its origin). From a conversation OneJur proposes the
// task first (the title, the notes, a day the conversation said and its steps), saying it may err; the person changes
// what they want and creates it, of whom they choose. Nothing becomes a task before the person creates it, and what was
// typed is never written over by a proposal that arrives late. Every limit is the rule's (TR-A08).
import { TASK_LIMITS, TASK_MINIMUMS } from "@onejur/rules/tarefa";
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { StateLine } from "../../../ui/state-line.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { UnsavedQuestion, useKitWords } from "../../../ui/unsaved.tsx";
import type { FirmPerson, TaskProposalView } from "./types.ts";

export type NewTaskOrigin =
  | { kind: "internal" }
  | { kind: "case"; id: string; number: number }
  | { kind: "conversation"; id: string; name: string | null };

export interface NewTaskActions {
  /** Creates the task; answers its id or the code of the refusal. */
  create: (fields: Record<string, unknown>) => Promise<{ task: string | null; code: string | null }>;
  /** Asks OneJur to propose the task from the conversation; answers the proposal the panel waits for. */
  propose?: (conversation: string) => Promise<{ proposal: string | null; code: string | null }>;
}

export type NewTaskWords = Record<string, string>;

const EVERY_MS = 1_500;
const AT_MOST_MS = 120_000;

export function NewTaskPanel({
  origin,
  people,
  me,
  actions,
  words,
  onClose,
}: {
  origin: NewTaskOrigin;
  people: FirmPerson[];
  me: string;
  actions: NewTaskActions;
  words: NewTaskWords;
  onClose: () => void;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [owner, setOwner] = useState(me);
  const [due, setDue] = useState("");
  const [steps, setSteps] = useState("");
  const [proposal, setProposal] = useState<"none" | "waiting" | "read" | "failed">(
    origin.kind === "conversation" && actions.propose ? "waiting" : "none",
  );
  const [said, setSaid] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const kit = useKitWords();
  const typed = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (origin.kind !== "conversation" || !actions.propose) return;
    const propose = actions.propose;
    void (async () => {
      const asked = await propose(origin.id).catch(() => ({ proposal: null, code: "failed" }));
      if (!asked.proposal) {
        if (alive.current) setProposal("failed");
        return;
      }
      const until = Date.now() + AT_MOST_MS;
      while (alive.current && Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
        const response = await fetch(`/api/tarefas/propostas/${asked.proposal}`, { cache: "no-store" }).catch(
          () => null,
        );
        if (!response?.ok) continue;
        const answer = (await response.json().catch(() => null)) as TaskProposalView | null;
        if (answer?.status === "done" && answer.result) {
          if (!alive.current) return;
          // What the person already typed is theirs: a late proposal never writes over it.
          if (!typed.current) {
            setTitle(answer.result.title);
            setNotes(answer.result.notes);
            setDue(answer.result.dueOn);
            setSteps(answer.result.checklist.join("\n"));
          }
          setProposal("read");
          return;
        }
        if (answer?.status === "failed") {
          if (alive.current) setProposal("failed");
          return;
        }
      }
      if (alive.current) setProposal("failed");
    })();
    return () => {
      alive.current = false;
    };
    // The proposal is asked once, when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const type = (set: (value: string) => void) => (value: string) => {
    typed.current = true;
    set(value);
  };
  // The panel asks its own question, not the kit's: what OneJur proposed from the conversation is set in code, which
  // the kit's guard cannot see, and it counts as typed (the product rule "what the product filled counts as typed").
  const dirty = title.trim() !== "" || notes.trim() !== "" || steps.trim() !== "";
  const close = () => {
    if (dirty && kit && !leaving) {
      setLeaving(true);
      return;
    }
    onClose();
  };

  const checklist = steps
    .split("\n")
    .map((line) => line.replace(/\s+/gu, " ").trim())
    .filter(Boolean);
  const tooMany = checklist.length > TASK_LIMITS.checklistItems;
  const tooLong = checklist.some((line) => line.length > TASK_LIMITS.checklistItem);

  const create = () => {
    const clean = title.replace(/\s+/gu, " ").trim();
    if (clean.length < TASK_MINIMUMS.title) {
      setSaid(words["error.title"] ?? null);
      return;
    }
    if (tooMany || tooLong) {
      setSaid(words["error.checklist"] ?? null);
      return;
    }
    start(async () => {
      const fields: Record<string, unknown> = {
        title: clean,
        notes: notes.trim() || null,
        owner_id: owner || null,
        due_on: due || null,
        origin: origin.kind,
        checklist,
      };
      if (origin.kind === "case") fields.case_id = origin.id;
      if (origin.kind === "conversation") fields.conversation_id = origin.id;
      const result = await actions.create(fields).catch(() => ({ task: null, code: "failed" }));
      if (result.code || !result.task) {
        setSaid(words[`error.${result.code ?? "failed"}`] ?? words["error.failed"] ?? null);
        return;
      }
      router.refresh();
      onClose();
    });
  };

  return (
    <Drawer
      title={w("new.title")}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={close}
      unsaved={false}
      footer={
        leaving && kit ? (
          <UnsavedQuestion words={kit.unsaved} onKeep={() => setLeaving(false)} onLeave={onClose} />
        ) : (
          <Button disabled={pending || proposal === "waiting"} onClick={create}>
            {pending ? w("new.creating") : w("new.create")}
          </Button>
        )
      }
    >
      {origin.kind === "case" ? (
        <p className="text-text-muted text-sm">{w("card.case", { number: origin.number })}</p>
      ) : null}
      {origin.kind === "conversation" ? (
        <p className="text-text-muted text-sm">
          {w("new.from_conversation", { name: origin.name ?? w("field.no_name") })}
        </p>
      ) : null}
      {proposal === "waiting" ? <StateLine doing={w("new.proposing")} /> : null}
      {proposal === "read" ? <p className="text-text-muted text-sm">{w("new.proposed")}</p> : null}
      {proposal === "failed" ? <p className="text-text-muted text-sm">{w("new.not_proposed")}</p> : null}
      {said ? (
        <p role="alert" className="text-text-primary flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {said}
        </p>
      ) : null}
      <Field
        name="titulo"
        label={w("field.title")}
        value={title}
        required
        minLength={TASK_MINIMUMS.title}
        maxLength={TASK_LIMITS.title}
        onChange={(event) => type(setTitle)(event.target.value)}
        hint={w("field.count", { count: title.length, most: TASK_LIMITS.title })}
      />
      <TextAreaField
        name="notas"
        label={w("field.notes")}
        value={notes}
        rows={3}
        maxLength={TASK_LIMITS.notes}
        onChange={(event) => type(setNotes)(event.target.value)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          name="responsavel"
          label={w("field.owner")}
          value={owner}
          options={[
            { value: "", label: w("field.nobody") },
            ...people.map((person) => ({ value: person.id, label: person.name ?? w("field.no_name") })),
          ]}
          onChange={(event) => setOwner(event.target.value)}
        />
        <Field
          name="dia"
          label={w("field.due")}
          type="date"
          value={due}
          onChange={(event) => type(setDue)(event.target.value)}
        />
      </div>
      <TextAreaField
        name="checklist"
        label={w("new.checklist")}
        value={steps}
        rows={3}
        hint={w("new.checklist_hint", { most: TASK_LIMITS.checklistItems })}
        error={tooMany || tooLong ? (words["error.checklist"] ?? null) : null}
        onChange={(event) => type(setSteps)(event.target.value)}
      />
    </Drawer>
  );
}

/** The button that opens a new task's panel, wherever a task may start (the board, a case, a conversation). */
export function NewTaskButton({
  label,
  variant = "outline",
  ...panel
}: {
  label: string;
  variant?: "primary" | "outline" | "text";
  origin: NewTaskOrigin;
  people: FirmPerson[];
  me: string;
  actions: NewTaskActions;
  words: NewTaskWords;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? <NewTaskPanel {...panel} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
