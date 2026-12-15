"use client";

// The closing goals of a view and the side panel that creates or changes one (parity TR-056), for who manages them: the
// area first (an area of the firm brings its kinds of case), the period by "Este mês", "Próximo mês", "Este trimestre"
// or two days, and how many closings it asks. A goal is archived with its reason, said in the dialog before it goes,
// and brought back from "Arquivadas". What was typed stays when the save is refused (useKeptForm), and the panel
// says the refusal beside what it is about. Every word comes from the server.
import { ArchiveIcon, ArrowCounterClockwiseIcon, PencilSimpleIcon, PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { useKeptForm } from "../../../ui/kept-form.ts";
import { Notice } from "../../../ui/notice.tsx";
import {
  GOAL_LIMITS,
  goalProgress,
  periodPresets,
  type ClosingGoal,
  type GoalArea,
  type PeriodPreset,
} from "./metas.ts";

export interface GoalsPanelWords {
  new: string;
  panelNew: string;
  panelEdit: string;
  close: string;
  area: string;
  areaAll: string;
  caseType: string;
  caseTypeAll: string;
  period: string;
  presets: Record<PeriodPreset | "other", string>;
  starts: string;
  ends: string;
  target: string;
  targetHint: string;
  save: string;
  saving: string;
  edit: string;
  archive: string;
  restore: string;
  restoring: string;
  archiveTitle: string;
  /** "A meta de {period} sai das listas e da controladoria." */
  archiveLine: string;
  archiveStays: string;
  reason: string;
  reasonHint: string;
  archiving: string;
  cancel: string;
  /** "{done} de {target} fechamentos" */
  progress: string;
  /** "Motivo: {reason}" */
  archivedReason: string;
  failed: string;
  errors: Record<string, string>;
}

/** What the page says of each goal: its name and its scope, said on the server. */
export interface GoalShown extends ClosingGoal {
  period: string;
  scope: string;
}

type SaveState = { code: string | null; field: string | null; view: string | null };

export function GoalsPanel({
  goals,
  areas,
  today,
  mayManage,
  startOpen,
  words,
  save,
  archive,
}: {
  goals: GoalShown[];
  areas: GoalArea[];
  today: string;
  mayManage: boolean;
  startOpen: boolean;
  words: GoalsPanelWords;
  save: (previous: SaveState, form: FormData) => Promise<SaveState>;
  archive: (input: { id: string; archive: boolean; reason: string | null }) => Promise<{ code: string | null }>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<GoalShown | "new" | null>(startOpen && mayManage ? "new" : null);
  const [archiving, setArchiving] = useState<GoalShown | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const restore = (goal: GoalShown) =>
    start(async () => {
      const result = await archive({ id: goal.id, archive: false, reason: null }).catch(() => ({ code: "failed" }));
      setMessage(result.code ? (words.errors[result.code] ?? words.failed) : null);
      if (!result.code) router.refresh();
    });
  return (
    <div className="flex flex-col gap-4">
      {mayManage ? (
        <Button className="self-start" onClick={() => setEditing("new")}>
          <PlusIcon size={18} aria-hidden />
          {words.new}
        </Button>
      ) : null}
      {message ? <Notice tone="warning">{message}</Notice> : null}
      <ul className="flex flex-col gap-3">
        {goals.map((goal) => {
          const progress = goalProgress(goal);
          return (
            <li key={goal.id} className="border-grey-100 bg-background-paper flex flex-col gap-2 rounded-xl border p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="text-text-primary text-base font-bold">{goal.period}</h3>
                  <span className="text-text-muted text-sm">{goal.scope}</span>
                </div>
                {mayManage ? (
                  <span className="flex flex-wrap gap-2">
                    {goal.archivedAt ? (
                      <Button variant="outline" size="sm" disabled={pending} onClick={() => restore(goal)}>
                        <ArrowCounterClockwiseIcon size={16} aria-hidden />
                        {pending ? words.restoring : words.restore}
                      </Button>
                    ) : (
                      <>
                        <Button variant="outline" size="sm" onClick={() => setEditing(goal)}>
                          <PencilSimpleIcon size={16} aria-hidden />
                          {words.edit}
                        </Button>
                        <Button variant="text" size="sm" onClick={() => setArchiving(goal)}>
                          <ArchiveIcon size={16} aria-hidden />
                          {words.archive}
                        </Button>
                      </>
                    )}
                  </span>
                ) : null}
              </div>
              <span
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progress.target}
                aria-valuenow={Math.min(progress.done, progress.target)}
                aria-label={fillTemplate(words.progress, { done: progress.done, target: progress.target })}
                className="bg-grey-50 block h-2 overflow-hidden rounded-full"
              >
                <span className="bg-primary block h-full rounded-full" style={{ width: `${progress.percent}%` }} />
              </span>
              <span className="text-text-secondary-dark text-sm">
                {fillTemplate(words.progress, { done: progress.done, target: progress.target })}
              </span>
              {goal.archiveReason ? (
                <span className="text-text-muted text-sm">
                  {fillTemplate(words.archivedReason, { reason: goal.archiveReason })}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {editing ? (
        <GoalForm
          goal={editing === "new" ? null : editing}
          areas={areas}
          today={today}
          words={words}
          save={save}
          onClose={() => setEditing(null)}
          onSaved={(view) => {
            setEditing(null);
            router.replace(view ? `/controladoria/metas?ver=${view}` : "/controladoria/metas");
            router.refresh();
          }}
        />
      ) : null}
      {archiving ? (
        <ArchiveDialog
          goal={archiving}
          words={words}
          archive={archive}
          onClose={() => setArchiving(null)}
          onDone={() => {
            setArchiving(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function GoalForm({
  goal,
  areas,
  today,
  words,
  save,
  onClose,
  onSaved,
}: {
  goal: GoalShown | null;
  areas: GoalArea[];
  today: string;
  words: GoalsPanelWords;
  save: (previous: SaveState, form: FormData) => Promise<SaveState>;
  onClose: () => void;
  onSaved: (view: string | null) => void;
}) {
  const presets = periodPresets(today);
  const presetOf = (startsOn: string, endsOn: string): PeriodPreset | "other" =>
    (Object.keys(presets) as PeriodPreset[]).find(
      (key) => presets[key].startsOn === startsOn && presets[key].endsOn === endsOn,
    ) ?? "other";
  const [area, setArea] = useState(goal?.area ?? "");
  const [preset, setPreset] = useState<PeriodPreset | "other">(goal ? presetOf(goal.startsOn, goal.endsOn) : "month");
  const [range, setRange] = useState(goal ? { startsOn: goal.startsOn, endsOn: goal.endsOn } : { ...presets.month });
  const { state, pending, form } = useKeptForm<Promise<SaveState>>(
    async (previous, data) => {
      const result = await save(previous, data);
      if (!result.code) onSaved(result.view);
      return result;
    },
    { code: null, field: null, view: null },
  );
  const types = areas.find((item) => item.id === area)?.types ?? [];
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const field = "border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal";
  return (
    <Drawer
      title={goal ? words.panelEdit : words.panelNew}
      closeLabel={words.close}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={onClose}
    >
      <form {...form} className="flex flex-col gap-4 p-5">
        <input type="hidden" name="id" value={goal?.id ?? ""} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {words.area}
          <select name="area" value={area} onChange={(event) => setArea(event.target.value)} className={field}>
            <option value="">{words.areaAll}</option>
            {areas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {types.length > 0 ? (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {words.caseType}
            <select name="caseType" defaultValue={goal?.area === area ? (goal?.caseType ?? "") : ""} className={field}>
              <option value="">{words.caseTypeAll}</option>
              {types.map((type) => (
                <option key={type.key} value={type.key}>
                  {type.name}
                </option>
              ))}
            </select>
            {state.field === "caseType" && error ? (
              <span className="text-error text-sm font-normal">{error}</span>
            ) : null}
          </label>
        ) : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">{words.period}</legend>
          <span className="flex flex-wrap gap-2">
            {(["month", "next", "quarter", "other"] as const).map((key) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="preset"
                  value={key}
                  checked={preset === key}
                  onChange={() => {
                    setPreset(key);
                    if (key !== "other") setRange({ ...presets[key] });
                  }}
                />
                {words.presets[key]}
              </label>
            ))}
          </span>
          <span className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {words.starts}
              <input
                type="date"
                name="startsOn"
                required
                value={range.startsOn}
                readOnly={preset !== "other"}
                onChange={(event) => setRange({ ...range, startsOn: event.target.value })}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {words.ends}
              <input
                type="date"
                name="endsOn"
                required
                value={range.endsOn}
                readOnly={preset !== "other"}
                onChange={(event) => setRange({ ...range, endsOn: event.target.value })}
                className={field}
              />
            </label>
          </span>
          {state.field === "period" && error ? <span className="text-error text-sm">{error}</span> : null}
        </fieldset>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {words.target}
          <input
            type="number"
            name="target"
            required
            min={1}
            max={GOAL_LIMITS.targetMax}
            step={1}
            inputMode="numeric"
            defaultValue={goal?.target ?? ""}
            className={field}
          />
          <span className="text-text-muted text-sm font-normal">{words.targetHint}</span>
          {state.field === "target" && error ? <span className="text-error text-sm font-normal">{error}</span> : null}
        </label>
        {error && !state.field ? <Notice tone="warning">{error}</Notice> : null}
        <span className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? words.saving : words.save}
          </Button>
          <Button variant="text" disabled={pending} onClick={onClose}>
            {words.cancel}
          </Button>
        </span>
      </form>
    </Drawer>
  );
}

function ArchiveDialog({
  goal,
  words,
  archive,
  onClose,
  onDone,
}: {
  goal: GoalShown;
  words: GoalsPanelWords;
  archive: (input: { id: string; archive: boolean; reason: string | null }) => Promise<{ code: string | null }>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog
      open
      title={words.archiveTitle}
      onClose={onClose}
      footer={
        <>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await archive({ id: goal.id, archive: true, reason }).catch(() => ({ code: "failed" }));
                if (result.code) setError(words.errors[result.code] ?? words.failed);
                else onDone();
              })
            }
          >
            {pending ? words.archiving : words.archive}
          </Button>
          <Button variant="text" disabled={pending} onClick={onClose}>
            {words.cancel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-text-secondary-dark text-sm">{fillTemplate(words.archiveLine, { period: goal.period })}</p>
        <p className="text-text-secondary-dark text-sm">{words.archiveStays}</p>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {words.reason}
          <input
            name="reason"
            value={reason}
            minLength={GOAL_LIMITS.reasonMin}
            maxLength={GOAL_LIMITS.reasonMax}
            onChange={(event) => setReason(event.target.value)}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
          <span className="text-text-muted text-sm font-normal">{words.reasonHint}</span>
        </label>
        {error ? <Notice tone="warning">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
