"use client";

// The firm's POPs (parity TR-032, TR-033): first what is in force for each event (a confirmed deadline of each act, a
// case opened, an admission, an exit, by hand), each POP with its steps and how many times it was applied; then the
// archived ones with why. A new POP starts from the firm's written procedure (a PDF, a photo or a Word document): OneJur
// reads its name, what pulls it and its steps with their days and who does them, says it may err and what to check,
// and the file goes back at once; the person checks and saves. Writing by hand stays below, as the exception. Who
// decides for the firm and the controladoria write; everyone reads. A POP used leaves by archiving with its reason.
import {
  FIRM_FUNCTIONS,
  popCountsBefore,
  popOffsetCode,
  popStepsProblem,
  POP_TRIGGERS,
  readPopOffset,
  TASK_LIMITS,
  TASK_MINIMUMS,
  type PopStep,
  type PopTrigger,
  type PopWho,
} from "@onejur/rules/tarefa";
import { ArrowDownIcon, ArrowUpIcon, ListChecksIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmButton, type ActsWords } from "../../../ui/acts-menu.tsx";
import { Button } from "../../../ui/button.tsx";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { EmptyState } from "../../../ui/empty-state.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { ReadDocument, type ReadDocumentActions, type ReadDocumentWords } from "../../../ui/read-document.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { UnsavedQuestion, useKitWords } from "../../../ui/unsaved.tsx";
import { offsetSaid, offsetWordsOf } from "./tasks.ts";
import type { PopRow, PopsPage } from "./types.ts";

export interface PopsActions {
  save: (input: {
    pop: string | null;
    name: string;
    trigger: PopTrigger;
    acts: string[];
    steps: PopStep[];
    reading: string | null;
  }) => Promise<{ code: string | null }>;
  archive: (pop: string, reason: string) => Promise<{ code: string | null }>;
  /** The written procedure: reserved, sent, read (the reading's id); then given back at once. */
  read: ReadDocumentActions;
  forget: (file: string) => Promise<{ code: string | null }>;
}

export type PopsWords = Record<string, string>;

/** A step as the editor holds it: the offset in its three parts, the checklist as lines. */
interface Draft {
  title: string;
  direction: "after" | "before";
  days: string;
  business: boolean;
  who: PopWho;
  function: string;
  user: string;
  oneWork: string;
  message: string;
  checklist: string;
  after: string;
  /** Filled by OneJur's reading of the firm's procedure and not changed since: marked "Lido" until somebody does. */
  read?: boolean;
}

const draftOf = (step: PopStep): Draft => {
  const offset = readPopOffset(step.offset) ?? { direction: "after" as const, days: 0, counting: "calendar" as const };
  return {
    title: step.title,
    direction: offset.direction,
    days: String(offset.days),
    business: offset.counting === "business",
    who: step.who,
    function: step.function ?? "",
    user: step.user ?? "",
    oneWork: step.one_work ?? "",
    message: step.message ?? "",
    checklist: (step.checklist ?? []).join("\n"),
    after: step.after ? String(step.after) : "",
  };
};

const EMPTY_STEP: Draft = {
  title: "",
  direction: "after",
  days: "0",
  business: true,
  who: "responsible",
  function: "",
  user: "",
  oneWork: "",
  message: "",
  checklist: "",
  after: "",
};

function stepOf(draft: Draft): PopStep {
  const days = Math.min(Math.max(Math.trunc(Number(draft.days) || 0), 0), 365);
  return {
    title: draft.title.replace(/\s+/gu, " ").trim(),
    offset: popOffsetCode({ direction: draft.direction, days, counting: draft.business ? "business" : "calendar" }),
    who: draft.who,
    ...(draft.who === "function" ? { function: (draft.function || null) as PopStep["function"] } : {}),
    ...(draft.who === "person" ? { user: draft.user || null } : {}),
    ...(draft.who === "one" ? { one_work: (draft.oneWork || null) as PopStep["one_work"] } : {}),
    ...(draft.who === "one" && draft.oneWork === "notify_client" ? { message: draft.message.trim() } : {}),
    checklist: draft.checklist
      .split("\n")
      .map((line) => line.replace(/\s+/gu, " ").trim())
      .filter(Boolean),
    ...(draft.after ? { after: Number(draft.after) } : {}),
  };
}

/** Who a step may be of, by what pulls the POP: OneJur's piece only for a deadline, the client only where there is a case. */
function whoOptions(trigger: PopTrigger): PopWho[] {
  const team = trigger === "admission" || trigger === "exit";
  return team
    ? ["applier", "function", "person"]
    : ["responsible", "case_lawyer", "function", "person", "applier", "one"];
}

export function Pops({
  page,
  actions,
  words,
  readWords,
  actsWords,
}: {
  page: PopsPage;
  actions: PopsActions;
  words: PopsWords;
  readWords: ReadDocumentWords;
  actsWords: ActsWords;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key);
  const [editing, setEditing] = useState<PopRow | "new" | null>(null);
  // What came of a save, said over the list it landed in (the panel closed): its name and its event's card.
  const [saved, setSaved] = useState<string | null>(null);
  const offsets = offsetWordsOf(words);
  const live = page.pops.filter((pop) => !pop.archived_at);
  const archived = page.pops.filter((pop) => pop.archived_at);
  const actName = new Map(page.acts.map((act) => [act.slug, act.name]));
  const personName = new Map(page.people.map((person) => [person.id, person.name ?? w("field.no_name")]));

  const whoSaid = (step: PopStep): string => {
    if (step.who === "function") return w(`pops.function.${step.function ?? ""}`);
    if (step.who === "person") return personName.get(step.user ?? "") ?? w("field.no_name");
    if (step.who === "one") return w(`pops.one.${step.one_work ?? ""}`);
    return w(`pops.who.${step.who}`);
  };

  const popCard = (pop: PopRow) => (
    <li key={pop.id} className="border-grey-100 flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-text-primary-dark font-bold">{pop.name}</span>
        <span className="text-text-muted text-xs">
          {pop.runs > 0
            ? w(pop.runs === 1 ? "pops.runs_one" : "pops.runs", { count: pop.runs, cases: pop.cases })
            : w("pops.never")}
        </span>
      </div>
      {pop.trigger === "deadline" ? (
        <p className="flex flex-wrap gap-2">
          {pop.acts.map((act) => (
            <Chip key={act}>{actName.get(act) ?? act}</Chip>
          ))}
        </p>
      ) : null}
      <ol className="text-text-primary m-0 flex list-decimal flex-col gap-1 pl-5 text-sm">
        {pop.steps.map((step, index) => (
          <li key={index}>
            <span className="font-semibold">{step.title}</span>
            <span className="text-text-muted">
              {" "}
              · {offsetSaid(step.offset, offsets)} · {whoSaid(step)}
            </span>
          </li>
        ))}
      </ol>
      {pop.archived_at ? (
        <p className="text-text-muted text-sm">{w("pops.archived_why", { reason: pop.archive_reason ?? "" })}</p>
      ) : page.can_edit ? (
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" size="sm" onClick={() => setEditing(pop)}>
            {w("pops.edit")}
          </Button>
          <ConfirmButton
            act={{
              key: `archive-${pop.id}`,
              label: w("pops.archive"),
              title: w("pops.archive_title", { name: pop.name }),
              line: w("pops.archive_line"),
              confirm: w("pops.archive"),
              note: {
                label: w("pops.archive_reason"),
                minLength: TASK_MINIMUMS.archiveReason,
                maxLength: TASK_LIMITS.archiveReason,
              },
              run: async (_value, note) => {
                const result = await actions.archive(pop.id, note ?? "");
                if (!result.code) router.refresh();
                return result;
              },
            }}
            words={actsWords}
            variant="text"
          />
        </div>
      ) : null}
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      {saved ? (
        <p role="status" className="text-text-secondary-dark text-sm">
          {saved}
        </p>
      ) : null}
      {live.length === 0 ? (
        // One empty state for the five events, where the definition teaches, never five cards saying "nothing here".
        <Card>
          <EmptyState
            icon={<ListChecksIcon size={32} />}
            title={w("pops.empty_title")}
            line={w("pops.empty_line")}
            action={
              page.can_edit ? (
                <Button variant="outline" size="sm" className="self-start" onClick={() => setEditing("new")}>
                  {w("pops.new")}
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {page.can_edit ? (
            <div>
              <Button onClick={() => setEditing("new")}>{w("pops.new")}</Button>
            </div>
          ) : null}
          {POP_TRIGGERS.filter((trigger) => live.some((pop) => pop.trigger === trigger)).map((trigger) => (
            <Card key={trigger}>
              <CardTitle hint={w(`pops.trigger_line.${trigger}`)}>{w(`pops.trigger.${trigger}`)}</CardTitle>
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {live.filter((pop) => pop.trigger === trigger).map(popCard)}
              </ul>
            </Card>
          ))}
          {POP_TRIGGERS.some((trigger) => !live.some((pop) => pop.trigger === trigger)) ? (
            <p className="text-text-muted text-sm">
              {w("pops.without", {
                events: POP_TRIGGERS.filter((trigger) => !live.some((pop) => pop.trigger === trigger))
                  .map((trigger) => w(`pops.trigger.${trigger}`))
                  .join(", "),
              })}
            </p>
          ) : null}
        </>
      )}
      {archived.length > 0 ? (
        <Card>
          <h2 className="text-text-primary-dark text-lg font-extrabold">{w("pops.archived")}</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">{archived.map(popCard)}</ul>
        </Card>
      ) : null}
      {editing ? (
        <PopEditor
          pop={editing === "new" ? null : editing}
          page={page}
          actions={actions}
          w={w}
          words={words}
          readWords={readWords}
          onClose={() => setEditing(null)}
          onSaved={(name, trigger) => setSaved(w("pops.saved", { name, event: w(`pops.trigger.${trigger}`) }))}
        />
      ) : null}
    </div>
  );
}

function PopEditor({
  pop,
  page,
  actions,
  w,
  words,
  readWords,
  onClose,
  onSaved,
}: {
  pop: PopRow | null;
  page: PopsPage;
  actions: PopsActions;
  w: (key: string, values?: Record<string, string | number>) => string;
  words: PopsWords;
  readWords: ReadDocumentWords;
  onClose: () => void;
  onSaved: (name: string, trigger: PopTrigger) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(pop?.name ?? "");
  const [trigger, setTrigger] = useState<PopTrigger>(pop?.trigger ?? "case_opened");
  const [acts, setActs] = useState<string[]>(pop?.acts ?? []);
  const [steps, setSteps] = useState<Draft[]>(pop ? pop.steps.map(draftOf) : [{ ...EMPTY_STEP }]);
  const [reading, setReading] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const [touched, setTouched] = useState(false);
  // The name and the event OneJur read from the procedure, marked "Lido" until somebody changes them.
  const [readName, setReadName] = useState(false);
  const [readTrigger, setReadTrigger] = useState(false);
  const countsBefore = popCountsBefore(trigger);
  const readMark = (shown: boolean) => (shown ? <Chip tone="primary">{w("pops.read_mark")}</Chip> : undefined);
  const kit = useKitWords();

  const touch = () => setTouched(true);
  const setStep = (index: number, change: Partial<Draft>) => {
    touch();
    setSteps((list) => list.map((step, at) => (at === index ? { ...step, ...change, read: false } : step)));
  };
  const moveStep = (index: number, by: number) => {
    touch();
    setSteps((list) => {
      const next = [...list];
      const [step] = next.splice(index, 1);
      next.splice(index + by, 0, step!);
      // A wait on a step that moved past it no longer holds.
      return next.map((entry, at) => (entry.after && Number(entry.after) > at ? { ...entry, after: "" } : entry));
    });
  };

  // The editor asks its own question, not the kit's: what OneJur read from the procedure and the steps moved by their
  // arrows are set in code, which the kit's guard cannot see, and they count as typed.
  const close = () => {
    if (touched && kit && !leaving) {
      setLeaving(true);
      return;
    }
    onClose();
  };

  const save = () => {
    // A case opened or a POP by hand has nothing ahead: each step falls after the event (the rule refuses "before").
    const built = steps.map((step) => stepOf(countsBefore ? step : { ...step, direction: "after" }));
    const problem = popStepsProblem(built, trigger);
    if (problem) {
      setSaid(
        problem.step > 0
          ? w("pops.problem_step", { step: problem.step, what: w(`pops.problem.${problem.code}`) })
          : w(`pops.problem.${problem.code}`),
      );
      return;
    }
    if (name.replace(/\s+/gu, " ").trim().length < TASK_MINIMUMS.popName) {
      setSaid(words["error.name"] ?? null);
      return;
    }
    if (trigger === "deadline" && acts.length === 0) {
      setSaid(words["error.acts"] ?? null);
      return;
    }
    start(async () => {
      const result = await actions
        .save({ pop: pop?.id ?? null, name: name.trim(), trigger, acts, steps: built, reading })
        .catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid(words[`error.${result.code}`] ?? words["error.failed"] ?? null);
        return;
      }
      onSaved(name.replace(/\s+/gu, " ").trim(), trigger);
      router.refresh();
      onClose();
    });
  };

  const who = whoOptions(trigger);
  return (
    <Drawer
      title={pop ? w("pops.edit_title") : w("pops.new_title")}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={close}
      unsaved={false}
      wide
      footer={
        leaving && kit ? (
          <UnsavedQuestion words={kit.unsaved} onKeep={() => setLeaving(false)} onLeave={onClose} />
        ) : (
          <Button disabled={pending} onClick={save}>
            {pending ? w("pops.saving") : w("pops.save")}
          </Button>
        )
      }
    >
      {pop ? null : (
        <ReadDocument
          word
          actions={{
            ...actions.read,
            request: async (fileId) => {
              const asked = await actions.read.request(fileId);
              if (asked.ok && asked.data.reading) setReading(asked.data.reading);
              return asked;
            },
          }}
          words={readWords}
          onRead={(result, fileId) => {
            void actions.forget(fileId);
            const read = result as {
              isProcedure?: boolean;
              name?: string;
              trigger?: PopTrigger;
              steps?: PopStep[];
              note?: string;
            };
            if (!read.isProcedure || !read.steps?.length) return w("pops.read_none");
            touch();
            if (read.name) setName(read.name);
            if (read.trigger) setTrigger(read.trigger);
            setReadName(Boolean(read.name));
            setReadTrigger(Boolean(read.trigger));
            setSteps(read.steps.map((step) => ({ ...draftOf(step), read: true })));
            return [w("pops.read_done", { count: read.steps.length }), read.note].filter(Boolean).join(" ");
          }}
        />
      )}
      {said ? (
        <p role="alert" className="text-text-primary flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {said}
        </p>
      ) : null}
      <Field
        name="nome"
        label={w("pops.name")}
        value={name}
        required
        minLength={TASK_MINIMUMS.popName}
        maxLength={TASK_LIMITS.popName}
        hint={readMark(readName)}
        onChange={(event) => {
          touch();
          setName(event.target.value);
          setReadName(false);
        }}
      />
      <SelectField
        name="gatilho"
        label={w("pops.trigger_label")}
        value={trigger}
        options={POP_TRIGGERS.map((value) => ({ value, label: w(`pops.trigger.${value}`) }))}
        hint={readMark(readTrigger)}
        onChange={(event) => {
          touch();
          setTrigger(event.target.value as PopTrigger);
          setReadTrigger(false);
        }}
      />
      {trigger === "deadline" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-text-primary mb-1 text-sm font-semibold">{w("pops.acts")}</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {page.acts.map((act) => (
              <label key={act.slug} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={acts.includes(act.slug)}
                  onChange={(event) => {
                    touch();
                    setActs((list) =>
                      event.target.checked ? [...list, act.slug] : list.filter((slug) => slug !== act.slug),
                    );
                  }}
                />
                {act.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <h3 className="text-text-primary-dark text-base font-bold">{w("pops.steps")}</h3>
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {steps.map((step, index) => (
          <li key={index} className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="text-text-muted text-sm font-semibold">{w("pops.step", { step: index + 1 })}</span>
                {readMark(Boolean(step.read))}
              </span>
              <span className="flex gap-1">
                <Button
                  variant="text"
                  size="sm"
                  aria-label={w("pops.up")}
                  disabled={index === 0}
                  onClick={() => moveStep(index, -1)}
                >
                  <ArrowUpIcon size={16} aria-hidden />
                </Button>
                <Button
                  variant="text"
                  size="sm"
                  aria-label={w("pops.down")}
                  disabled={index === steps.length - 1}
                  onClick={() => moveStep(index, 1)}
                >
                  <ArrowDownIcon size={16} aria-hidden />
                </Button>
                <Button
                  variant="text"
                  size="sm"
                  disabled={steps.length === 1}
                  onClick={() => {
                    touch();
                    setSteps((list) => list.filter((_, at) => at !== index));
                  }}
                >
                  {w("pops.remove_step")}
                </Button>
              </span>
            </div>
            <Field
              name={`passo-${index}-titulo`}
              label={w("field.title")}
              value={step.title}
              maxLength={TASK_LIMITS.title}
              onChange={(event) => setStep(index, { title: event.target.value })}
            />
            <div className="flex flex-wrap items-end gap-3">
              {/* Counting back is offered only where the event has an end ahead (a deadline, an admission, an exit). */}
              {countsBefore ? (
                <SelectField
                  name={`passo-${index}-quando`}
                  label={w("pops.when")}
                  value={step.direction}
                  options={[
                    { value: "after", label: w("pops.after") },
                    { value: "before", label: w("pops.before") },
                  ]}
                  onChange={(event) => setStep(index, { direction: event.target.value as Draft["direction"] })}
                />
              ) : null}
              <Field
                name={`passo-${index}-dias`}
                label={countsBefore ? w("pops.days") : w("pops.days_after")}
                type="number"
                min={0}
                max={365}
                value={step.days}
                onChange={(event) => setStep(index, { days: event.target.value })}
                className="w-28"
              />
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={step.business}
                  onChange={(event) => setStep(index, { business: event.target.checked })}
                />
                {w("pops.business")}
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <SelectField
                name={`passo-${index}-quem`}
                label={w("pops.who_label")}
                value={who.includes(step.who) ? step.who : who[0]!}
                options={who.map((value) => ({ value, label: w(`pops.who.${value}`) }))}
                onChange={(event) => setStep(index, { who: event.target.value as PopWho })}
              />
              {step.who === "function" ? (
                <SelectField
                  name={`passo-${index}-funcao`}
                  label={w("pops.function_label")}
                  value={step.function}
                  placeholder={w("pops.pick")}
                  options={FIRM_FUNCTIONS.map((value) => ({ value, label: w(`pops.function.${value}`) }))}
                  onChange={(event) => setStep(index, { function: event.target.value })}
                />
              ) : null}
              {step.who === "person" ? (
                <SelectField
                  name={`passo-${index}-pessoa`}
                  label={w("pops.person_label")}
                  value={step.user}
                  placeholder={w("pops.pick")}
                  options={page.people.map((person) => ({
                    value: person.id,
                    label: person.name ?? w("field.no_name"),
                  }))}
                  onChange={(event) => setStep(index, { user: event.target.value })}
                />
              ) : null}
              {step.who === "one" ? (
                <SelectField
                  name={`passo-${index}-onejur`}
                  label={w("pops.one_label")}
                  value={step.oneWork}
                  placeholder={w("pops.pick")}
                  options={(trigger === "deadline" ? ["piece", "notify_client"] : ["notify_client"]).map((value) => ({
                    value,
                    label: w(`pops.one.${value}`),
                  }))}
                  onChange={(event) => setStep(index, { oneWork: event.target.value })}
                />
              ) : null}
              {index > 0 ? (
                <SelectField
                  name={`passo-${index}-espera`}
                  label={w("pops.after_step")}
                  value={step.after}
                  options={[
                    { value: "", label: w("pops.after_none") },
                    ...steps
                      .slice(0, index)
                      .map((_, at) => ({ value: String(at + 1), label: w("pops.step", { step: at + 1 }) })),
                  ]}
                  onChange={(event) => setStep(index, { after: event.target.value })}
                />
              ) : null}
            </div>
            {step.who === "one" && step.oneWork === "notify_client" ? (
              <TextAreaField
                name={`passo-${index}-mensagem`}
                label={w("pops.message")}
                hint={w("pops.message_hint")}
                value={step.message}
                rows={3}
                maxLength={TASK_LIMITS.stepMessage}
                onChange={(event) => setStep(index, { message: event.target.value })}
              />
            ) : null}
            <TextAreaField
              name={`passo-${index}-checklist`}
              label={w("new.checklist")}
              hint={w("new.checklist_hint", { most: TASK_LIMITS.stepChecklist })}
              value={step.checklist}
              rows={2}
              onChange={(event) => setStep(index, { checklist: event.target.value })}
            />
          </li>
        ))}
      </ol>
      {steps.length < TASK_LIMITS.popSteps ? (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              touch();
              setSteps((list) => [...list, { ...EMPTY_STEP }]);
            }}
          >
            {w("pops.add_step")}
          </Button>
        </div>
      ) : null}
    </Drawer>
  );
}
