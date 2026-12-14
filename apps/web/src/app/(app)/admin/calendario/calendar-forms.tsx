"use client";

// The forms of a court's forensic calendar (parity TB-108): a new day, with its kind and what the court's act calls
// it, cleared for the next one once saved; and the year's check against the court's act, at its https address. What
// came of each is said beside its button, in place.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { SelectField } from "../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { checkYearAction, saveDayAction, type CalendarState } from "./actions.ts";

export interface CalendarWords {
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const FRESH: CalendarState = { code: null, saved: false };

function Outcome({ state, pending, words }: { state: CalendarState; pending: boolean; words: CalendarWords }) {
  if (pending) return null;
  if (state.code) {
    return (
      <p role="alert" className="text-text-primary flex items-center gap-1.5 text-sm">
        <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
        {words.errors[state.code] ?? words.failed}
      </p>
    );
  }
  return state.saved ? (
    <span role="status" className="text-text-muted text-sm">
      {words.saved}
    </span>
  ) : null;
}

export function DayForm({
  court,
  year,
  kinds,
  labels,
  words,
}: {
  court: string;
  year: number;
  kinds: { value: string; label: string }[];
  labels: { day: string; kind: string; label: string; labelHint: string };
  words: CalendarWords;
}) {
  const { state, pending, form } = useKeptForm(saveDayAction.bind(null, court), FRESH, (done) => done.saved);
  return (
    <form {...form} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="calendario-dia"
          name="day"
          type="date"
          required
          min={`${year}-01-01`}
          max={`${year}-12-31`}
          label={labels.day}
        />
        <SelectField id="calendario-tipo" name="kind" label={labels.kind} options={kinds} defaultValue="closed" />
      </div>
      <Field
        id="calendario-nome"
        name="label"
        required
        minLength={2}
        maxLength={120}
        label={labels.label}
        hint={labels.labelHint}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        <Outcome state={state} pending={pending} words={words} />
      </div>
    </form>
  );
}

export function YearForm({
  court,
  year,
  sourceUrl,
  note,
  labels,
  words,
}: {
  court: string;
  year: number;
  sourceUrl: string;
  note: string;
  labels: { source: string; sourceHint: string; note: string };
  words: CalendarWords;
}) {
  const { state, pending, form } = useKeptForm(checkYearAction.bind(null, court, year), FRESH);
  return (
    <form {...form} className="flex flex-col gap-4">
      <Field
        id="calendario-ato"
        name="source_url"
        type="url"
        required
        pattern="https://.+"
        maxLength={600}
        label={labels.source}
        hint={labels.sourceHint}
        defaultValue={sourceUrl}
      />
      <TextAreaField id="calendario-nota" name="note" label={labels.note} maxLength={1000} defaultValue={note} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        <Outcome state={state} pending={pending} words={words} />
      </div>
    </form>
  );
}
