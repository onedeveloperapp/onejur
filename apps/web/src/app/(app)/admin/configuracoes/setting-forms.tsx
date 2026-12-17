"use client";

// The forms of the platform's configuration (parity OP-025): one number with its range, saved on its own, and the
// channels of OneJur's support, the WhatsApp in the kit's phone field (its mask and the phone's keypad; the server
// keeps the digits). What came of it is said beside the button.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { PhoneField } from "../../../../ui/phone-field.tsx";
import { saveSettingAction, saveSupportAction, type SettingState } from "./actions.ts";

export interface SettingWords {
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const FRESH: SettingState = { code: null, saved: false };

function Outcome({ state, pending, words }: { state: SettingState; pending: boolean; words: SettingWords }) {
  return state.saved && !pending ? (
    <span role="status" className="text-text-muted text-sm">
      {words.saved}
    </span>
  ) : null;
}

export function NumberForm({
  settingKey,
  label,
  hint,
  value,
  min,
  max,
  words,
}: {
  settingKey: string;
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  words: SettingWords;
}) {
  const { state, pending, form } = useKeptForm(saveSettingAction.bind(null, settingKey), FRESH);
  return (
    <form
      {...form}
      className="border-grey-100 flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-start"
    >
      <Field
        id={`config-${settingKey}`}
        name="value"
        type="number"
        min={min}
        max={max}
        required
        label={label}
        hint={hint}
        defaultValue={value}
        error={state.code ? (words.errors[state.code] ?? words.failed) : null}
        className="sm:w-96 [&_input]:max-w-36"
      />
      <div className="flex items-center gap-3 sm:mt-6.5">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        <Outcome state={state} pending={pending} words={words} />
      </div>
    </form>
  );
}

export function SupportForm({
  whatsapp,
  email,
  labels,
  words,
}: {
  whatsapp: string;
  email: string;
  labels: { whatsapp: string; email: string };
  words: SettingWords;
}) {
  const { state, pending, form } = useKeptForm(saveSupportAction, FRESH);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const atEmail = state.code === "email_invalid";
  return (
    <form {...form} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <PhoneField name="whatsapp" label={labels.whatsapp} defaultValue={whatsapp} error={atEmail ? null : error} />
        <Field name="email" type="email" label={labels.email} defaultValue={email} error={atEmail ? error : null} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        <Outcome state={state} pending={pending} words={words} />
      </div>
    </form>
  );
}
