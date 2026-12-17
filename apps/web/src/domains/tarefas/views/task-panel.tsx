"use client";

// A task's panel (parity TR-030, TR-031; the same panel on the board, the case and the attendance): its title and notes
// saved when they change, whose it is, its day and its column, its checklist, its comments naming colleagues with @
// (each told on their bell) and its history. OneJur's own task keeps only its notes editable and says it moves by
// itself. Nothing typed is lost: closing with something unsaved asks first (TR-030), and every limit is the rule's
// (TR-A08), held at the field, never cut.
import { TASK_LIMITS, TASK_MINIMUMS } from "@onejur/rules/tarefa";
import { DotsThreeIcon, RobotIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActsMenu } from "../../../ui/acts-menu.tsx";
import { Button } from "../../../ui/button.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { UnsavedQuestion, useKitWords } from "../../../ui/unsaved.tsx";
import { offsetSaid, offsetWordsOf } from "./tasks.ts";
import type { FirmPerson, TaskColumn, TaskDetail } from "./types.ts";

export type Settled = { code: string | null };

export interface TaskPanelActions {
  save: (task: string, fields: Record<string, unknown>) => Promise<Settled>;
  move: (task: string, column: string) => Promise<Settled>;
  done: (task: string, done: boolean) => Promise<Settled>;
  remove: (task: string) => Promise<Settled>;
  checklist: (input: {
    task: string;
    item: string | null;
    text: string | null;
    done: boolean | null;
    remove: boolean;
  }) => Promise<Settled>;
  comment: (task: string, body: string, mentions: string[]) => Promise<Settled>;
}

/** The panel's words, from the tarefas catalog on the server, with their {names} left for the island. */
export type TaskPanelWords = Record<string, string>;

/** Where the panel goes once its task is deleted: the board, told so above it ("Tarefa excluída."). */
function deletedHref(closeHref: string): string {
  return `${closeHref}${closeHref.includes("?") ? "&" : "?"}excluida=1`;
}

const WHEN = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

export function TaskPanel({
  task,
  columns,
  people,
  closeHref,
  readOnly,
  actions,
  words,
}: {
  task: TaskDetail;
  columns: TaskColumn[];
  people: FirmPerson[];
  /** Where closing goes: the same page without the task. */
  closeHref: string;
  /** A support visit only reads. */
  readOnly: boolean;
  actions: TaskPanelActions;
  words: TaskPanelWords;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? "");
  const [comment, setComment] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [item, setItem] = useState("");
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState({ title: task.title, notes: task.notes ?? "" });
  const [seen, setSeen] = useState(task.updated_at);
  const kit = useKitWords();

  // A new read of the task (after an act, or the firm's change) brings the fields up to it, unless the person is
  // writing in them.
  if (seen !== task.updated_at) {
    setSeen(task.updated_at);
    if (title === saved.title) setTitle(task.title);
    if (notes === saved.notes) setNotes(task.notes ?? "");
    setSaved({ title: task.title, notes: task.notes ?? "" });
  }

  const dirty =
    title.trim() !== saved.title || notes.trim() !== saved.notes.trim() || comment.trim() !== "" || item.trim() !== "";
  const refusal = (code: string) => words[`error.${code}`] ?? words["error.failed"] ?? "";

  const run = (work: () => Promise<Settled>, done?: string) =>
    start(async () => {
      const result = await work().catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid({ text: refusal(result.code), error: true });
        return;
      }
      setSaid({ text: done ?? w("panel.saved"), error: false });
      router.refresh();
    });

  // The panel asks its own question, not the kit's: its title, notes, person, day and column save themselves as they
  // change, so the kit's guard would call them unsaved; only what is typed and not kept yet asks.
  const close = () => {
    if (dirty && kit && !leaving) {
      setLeaving(true);
      return;
    }
    router.push(closeHref, { scroll: false });
  };

  const saveTitle = () => {
    const clean = title.replace(/\s+/gu, " ").trim();
    if (readOnly || task.by_one || clean === saved.title) return;
    if (clean.length < TASK_MINIMUMS.title) {
      setSaid({ text: refusal("title"), error: true });
      return;
    }
    run(async () => {
      const result = await actions.save(task.id, { title: clean });
      if (!result.code) setSaved((was) => ({ ...was, title: clean }));
      return result;
    });
  };

  const saveNotes = () => {
    if (readOnly || notes.trim() === saved.notes.trim()) return;
    run(async () => {
      const result = await actions.save(task.id, { notes: notes.trim() || null });
      if (!result.code) setSaved((was) => ({ ...was, notes: notes.trim() }));
      return result;
    });
  };

  const stage = columns.find((column) => column.id === task.column_id)?.stage ?? task.stage;
  const others = people.filter((person) => !mentions.includes(person.id));

  return (
    <Drawer
      title={task.by_one ? w("panel.title_one") : w("panel.title")}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={close}
      unsaved={false}
      wide
      footer={
        leaving && kit ? (
          <UnsavedQuestion
            words={kit.unsaved}
            onKeep={() => setLeaving(false)}
            onLeave={() => router.push(closeHref, { scroll: false })}
          />
        ) : readOnly || task.by_one ? undefined : (
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={pending} onClick={() => run(() => actions.done(task.id, !task.done_at))}>
              {task.done_at ? w("panel.reopen") : w("panel.done")}
            </Button>
          </div>
        )
      }
    >
      {task.by_one ? (
        <p className="bg-primary-tint text-text-primary flex items-start gap-2 rounded-md px-3.5 py-3 text-sm">
          <RobotIcon size={18} aria-hidden className="mt-0.5 shrink-0" />
          {task.one_work === "notify_client" ? w("panel.one_notify") : w("panel.one_piece")}
        </p>
      ) : null}
      {said ? (
        <p
          role="status"
          className={said.error ? "text-text-primary flex items-center gap-2 text-sm" : "text-text-muted text-sm"}
        >
          {said.error ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
          {said.text}
        </p>
      ) : null}

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Field
            name="titulo"
            label={w("field.title")}
            value={title}
            maxLength={TASK_LIMITS.title}
            minLength={TASK_MINIMUMS.title}
            required
            disabled={readOnly || task.by_one}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={saveTitle}
            hint={w("field.count", { count: title.length, most: TASK_LIMITS.title })}
          />
        </div>
        {/* Deleting ends the task with its checklist and comments, so it sits in the "⋯" and asks first (TR-030). */}
        {!readOnly && !task.by_one && task.can_delete ? (
          <div className="pt-6">
            <ActsMenu
              label={w("panel.acts")}
              icon={<DotsThreeIcon size={22} weight="bold" aria-hidden />}
              words={{
                back: w("panel.back"),
                confirm: w("panel.delete_confirm"),
                save: w("panel.delete_confirm"),
                working: w("panel.deleting"),
                failed: refusal("failed"),
                errors: Object.fromEntries(
                  Object.keys(words)
                    .filter((key) => key.startsWith("error."))
                    .map((key) => [key.slice(6), w(key)]),
                ),
              }}
              acts={[
                {
                  key: "excluir",
                  label: w("panel.delete"),
                  title: w("panel.delete_title"),
                  line: w("panel.delete_line"),
                  confirm: w("panel.delete_confirm"),
                  run: async () => {
                    const result = await actions.remove(task.id).catch(() => ({ code: "failed" }));
                    if (!result.code) router.push(deletedHref(closeHref), { scroll: false });
                    return result;
                  },
                },
              ]}
            />
          </div>
        ) : null}
      </div>
      {task.one_message ? (
        <div className="flex flex-col gap-1">
          <span className="text-text-muted text-xs">{w("panel.one_message")}</span>
          <p className="text-text-primary text-sm whitespace-pre-line">{task.one_message}</p>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          name="responsavel"
          label={w("field.owner")}
          value={task.owner_id ?? ""}
          disabled={readOnly || task.by_one || pending}
          options={[
            { value: "", label: task.by_one ? w("card.one") : w("field.nobody") },
            ...people.map((person) => ({ value: person.id, label: person.name ?? w("field.no_name") })),
          ]}
          onChange={(event) =>
            run(() => actions.save(task.id, { owner_id: event.target.value || null }), w("panel.owner_saved"))
          }
        />
        <Field
          name="dia"
          label={w("field.due")}
          type="date"
          value={task.due_on ?? ""}
          disabled={readOnly || task.by_one || pending}
          onChange={(event) => run(() => actions.save(task.id, { due_on: event.target.value || null }))}
        />
        <SelectField
          name="coluna"
          label={w("field.column")}
          value={task.column_id}
          disabled={readOnly || task.by_one || pending}
          options={columns.map((column) => ({ value: column.id, label: column.name }))}
          onChange={(event) => run(() => actions.move(task.id, event.target.value))}
        />
      </div>
      <p className="text-text-muted flex flex-wrap gap-x-3 text-xs">
        {stage === "done" && task.done_at ? (
          <span>{w("panel.done_at", { when: WHEN.format(new Date(task.done_at)) })}</span>
        ) : null}
        {task.case_number ? <span>{w("card.case", { number: task.case_number })}</span> : null}
        {task.conversation ? <span>{w("panel.conversation", { name: task.conversation })}</span> : null}
        {task.pop ? (
          <span>
            {[w("panel.pop", { name: task.pop }), offsetSaid(task.offset_code, offsetWordsOf(words))]
              .filter(Boolean)
              .join(" · ")}
          </span>
        ) : null}
        {task.deadline ? <span>{w("panel.deadline", { title: task.deadline.title })}</span> : null}
        {task.waits_for ? (
          <span>
            {task.waits_for.done
              ? w("panel.waited_done", { title: task.waits_for.title })
              : w("panel.waits_for", { title: task.waits_for.title })}
          </span>
        ) : null}
      </p>
      <TextAreaField
        name="notas"
        label={w("field.notes")}
        value={notes}
        rows={4}
        maxLength={TASK_LIMITS.notes}
        disabled={readOnly}
        onChange={(event) => setNotes(event.target.value)}
        onBlur={saveNotes}
        hint={w("field.count", { count: notes.length, most: TASK_LIMITS.notes })}
      />

      <section className="flex flex-col gap-2" aria-label={w("checklist.title")}>
        <h3 className="text-text-primary-dark text-base font-bold">
          {w("checklist.title")}
          {task.checklist.length > 0 ? (
            <span className="text-text-muted ml-2 text-sm font-normal">
              {task.checklist.filter((entry) => entry.done).length}/{task.checklist.length}
            </span>
          ) : null}
        </h3>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {task.checklist.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={entry.done}
                  disabled={readOnly || pending}
                  onChange={(event) =>
                    run(() =>
                      actions.checklist({
                        task: task.id,
                        item: entry.id,
                        text: null,
                        done: event.target.checked,
                        remove: false,
                      }),
                    )
                  }
                />
                <span className={entry.done ? "text-text-muted line-through" : "text-text-primary"}>{entry.text}</span>
              </label>
              {readOnly ? null : (
                <Button
                  variant="text"
                  size="sm"
                  disabled={pending}
                  aria-label={w("checklist.remove_one", { item: entry.text })}
                  onClick={() =>
                    run(() =>
                      actions.checklist({ task: task.id, item: entry.id, text: null, done: null, remove: true }),
                    )
                  }
                >
                  {w("checklist.remove")}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {readOnly || task.checklist.length >= TASK_LIMITS.checklistItems ? null : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const text = item.replace(/\s+/gu, " ").trim();
              if (!text) return;
              run(async () => {
                const result = await actions.checklist({ task: task.id, item: null, text, done: null, remove: false });
                if (!result.code) setItem("");
                return result;
              });
            }}
          >
            <Field
              name="item"
              label={w("checklist.new")}
              value={item}
              maxLength={TASK_LIMITS.checklistItem}
              onChange={(event) => setItem(event.target.value)}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="outline" disabled={pending || !item.trim()}>
              {w("checklist.add")}
            </Button>
          </form>
        )}
      </section>

      <section className="flex flex-col gap-2" aria-label={w("comments.title")}>
        <h3 className="text-text-primary-dark text-base font-bold">{w("comments.title")}</h3>
        {task.comments.length === 0 ? <p className="text-text-muted text-sm">{w("comments.none")}</p> : null}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {task.comments.map((entry) => (
            <li key={entry.id} className="border-grey-100 flex flex-col gap-1 rounded-md border px-3.5 py-3">
              <span className="text-text-muted text-xs">
                {[entry.author ?? w("field.no_name"), WHEN.format(new Date(entry.at))].join(" · ")}
              </span>
              <p className="text-text-primary text-sm whitespace-pre-line">{entry.body}</p>
              {entry.mentions.length > 0 ? (
                <span className="text-text-muted text-xs">
                  {w("comments.told", { names: entry.mentions.map((name) => name ?? w("field.no_name")).join(", ") })}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {readOnly ? null : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const body = comment.trim();
              if (!body) return;
              run(async () => {
                const result = await actions.comment(task.id, body, mentions);
                if (!result.code) {
                  setComment("");
                  setMentions([]);
                }
                return result;
              }, w("comments.sent"));
            }}
          >
            <TextAreaField
              name="comentario"
              label={w("comments.new")}
              value={comment}
              rows={3}
              maxLength={TASK_LIMITS.comment}
              onChange={(event) => setComment(event.target.value)}
            />
            <div className="flex flex-wrap items-end gap-3">
              {mentions.length < TASK_LIMITS.mentions && others.length > 0 ? (
                <SelectField
                  name="avisar"
                  label={w("comments.mention")}
                  value=""
                  options={[
                    { value: "", label: w("comments.mention_pick") },
                    ...others.map((person) => ({ value: person.id, label: person.name ?? w("field.no_name") })),
                  ]}
                  onChange={(event) => {
                    const chosen = event.target.value;
                    if (chosen) setMentions((list) => [...list, chosen]);
                  }}
                />
              ) : null}
              <Button type="submit" variant="outline" disabled={pending || !comment.trim()}>
                {w("comments.send")}
              </Button>
            </div>
            {mentions.length > 0 ? (
              <p className="flex flex-wrap items-center gap-2">
                {mentions.map((person) => (
                  <button
                    key={person}
                    type="button"
                    className="cursor-pointer"
                    aria-label={w("comments.unmention", { name: people.find((p) => p.id === person)?.name ?? "" })}
                    onClick={() => setMentions((list) => list.filter((entry) => entry !== person))}
                  >
                    <Chip tone="primary">@{people.find((p) => p.id === person)?.name ?? w("field.no_name")}</Chip>
                  </button>
                ))}
              </p>
            ) : null}
          </form>
        )}
      </section>

      <section className="flex flex-col gap-2" aria-label={w("history.title")}>
        <h3 className="text-text-primary-dark text-base font-bold">{w("history.title")}</h3>
        <ol className="m-0 flex list-none flex-col p-0">
          {task.events.map((event, index) => (
            <li
              key={`${event.at}-${index}`}
              className="border-grey-100 flex flex-col gap-0.5 border-t py-2 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-4"
            >
              <span className="text-text-muted w-32 shrink-0 text-xs tabular-nums">
                {WHEN.format(new Date(event.at))}
              </span>
              <span className="text-text-primary text-sm">{words[`history.${event.kind}`] ?? w("history.other")}</span>
              <span className="text-text-muted text-xs sm:ml-auto">
                {event.actor_type === "person"
                  ? (event.actor ?? w("field.no_name"))
                  : w(`history.actor.${event.actor_type}`)}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </Drawer>
  );
}
