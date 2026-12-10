"use client";

// Letting the support in (parity OP-018): for how long, from the hours the platform allows, and an optional note for
// the support. A new authorization replaces the open one, so the same form changes the time left.
import { Button } from "../../../../../ui/button.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { grantSupportAction } from "./actions.ts";

export interface SupportWords {
  hours: string;
  note: string;
  noteHint: string;
  submit: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

export function SupportForm({
  options,
  initial,
  words,
}: {
  options: { value: string; label: string }[];
  initial: string;
  words: SupportWords;
}) {
  const { state, pending, form } = useKeptForm(grantSupportAction, { code: null, done: false });
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      <SelectField
        name="hours"
        label={words.hours}
        options={options}
        defaultValue={initial}
        required
        className="sm:max-w-60"
        error={state.code === "hours_invalid" ? error : null}
      />
      <TextAreaField name="note" label={words.note} hint={words.noteHint} maxLength={300} />
      {error && state.code !== "hours_invalid" ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.submit}
        </Button>
        {state.done && !pending ? (
          <span role="status" className="text-text-secondary-dark text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
