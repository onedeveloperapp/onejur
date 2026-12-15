"use client";

// The forms of "Perfil" (parity ID-039): each saves its own card and says what came of it beside its button ("Salvo.",
// "Nada mudou."), the refusal beside the field it names. What was typed stays in the field after a refusal.
import { useOptimistic, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PhoneField } from "../../../../ui/phone-field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { saveProfileAction, saveWhatsappAction, type SaveState } from "./actions.ts";
import { useKeptForm } from "../../../../ui/kept-form.ts";

export interface SaveWords {
  save: string;
  saving: string;
  saved: string;
  unchanged: string;
  failed: string;
  errors: Record<string, string>;
}

const START: SaveState = { code: null, outcome: null };

function Outcome({ state, words, saved }: { state: SaveState; words: SaveWords; saved?: string }) {
  if (state.outcome === "changed")
    return <span className="text-text-secondary-dark text-sm">{saved ?? words.saved}</span>;
  if (state.outcome === "unchanged") return <span className="text-text-muted text-sm">{words.unchanged}</span>;
  return null;
}

export function ProfileForm({
  name,
  timeZone,
  zones,
  labels,
  words,
}: {
  name: string;
  timeZone: string;
  zones: { value: string; label: string }[];
  labels: { name: string; zone: string };
  words: SaveWords;
}) {
  const { state, pending, form } = useKeptForm(saveProfileAction, START);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      <Field
        name="name"
        label={labels.name}
        defaultValue={name}
        autoComplete="name"
        required
        minLength={3}
        maxLength={120}
        error={state.code === "name_short" ? error : null}
      />
      <SelectField
        name="timeZone"
        label={labels.zone}
        options={zones}
        defaultValue={timeZone}
        error={state.code === "time_zone_invalid" ? error : null}
      />
      {error && state.code !== "name_short" && state.code !== "time_zone_invalid" ? (
        <Notice tone="error">{error}</Notice>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {pending ? null : <Outcome state={state} words={words} />}
      </div>
    </form>
  );
}

export function WhatsappForm({
  whatsapp,
  label,
  words,
}: {
  whatsapp: string | null;
  label: string;
  words: SaveWords & { savedWhatsapp: string };
}) {
  const { state, pending, form } = useKeptForm(saveWhatsappAction, START);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      <PhoneField name="whatsapp" label={label} defaultValue={whatsapp} required error={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {pending ? null : <Outcome state={state} words={words} saved={words.savedWhatsapp} />}
      </div>
    </form>
  );
}

/** A switch that saves at once: it moves under the finger, and goes back with the refusal when the save fails. */
/** A choice of the person's own that saves as it is flipped: the news by e-mail, the urgent lines on WhatsApp. */
export function SettingSwitch({
  on,
  label,
  hint,
  words,
  run,
}: {
  on: boolean;
  label: string;
  hint: string;
  words: SaveWords;
  run: (on: boolean) => Promise<SaveState>;
}) {
  const [shown, setShown] = useOptimistic(on);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          role="switch"
          checked={shown}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.checked;
            start(async () => {
              setShown(next);
              const { code } = await run(next);
              setError(code ? (words.errors[code] ?? words.failed) : null);
            });
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="bg-grey-200 peer-checked:bg-primary peer-focus-visible:outline-primary after:bg-background-paper relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:transition-transform peer-checked:after:translate-x-5"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-text-primary font-semibold">{label}</span>
          <span className="text-text-muted text-sm">{hint}</span>
        </span>
      </label>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
