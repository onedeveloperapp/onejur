"use client";

// The operator's forms in the console of AI (parity IA-007, IA-073): the exchange rate the cost in reais is said by,
// and one model's prices with the page they were read on. Each refusal is said where it belongs, what was typed stays,
// and the line under the button says what came of it.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { priceAction, rateAction, type ConsoleFormState } from "./actions.ts";

export interface ConsoleFormWords {
  note: string;
  noteHint: string;
  save: string;
  saving: string;
  saved: string;
  unchanged: string;
  failed: string;
  errors: Record<string, string>;
  fields: Record<string, string>;
}

const START: ConsoleFormState = { code: null, outcome: null };

function useConsoleForm(
  act: (previous: ConsoleFormState, form: FormData) => Promise<ConsoleFormState>,
  words: ConsoleFormWords,
  fieldOf: Record<string, string>,
) {
  const { state, pending, form } = useKeptForm(act, START);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? fieldOf[state.code] : undefined;
  return { state, pending, form, error, at, errorAt: (field: string) => (at === field ? error : null) };
}

function Footer({
  words,
  pending,
  state,
  error,
  at,
}: {
  words: ConsoleFormWords;
  pending: boolean;
  state: ConsoleFormState;
  error: string | null;
  at: string | undefined;
}) {
  return (
    <>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {state.outcome && !pending ? (
          <span role="status" className="text-text-muted text-sm">
            {state.outcome === "changed" ? words.saved : words.unchanged}
          </span>
        ) : null}
      </div>
    </>
  );
}

function NoteField({ id, words, error }: { id: string; words: ConsoleFormWords; error: string | null }) {
  return (
    <TextAreaField
      id={id}
      name="note"
      label={words.note}
      hint={words.noteHint}
      required
      minLength={8}
      maxLength={500}
      rows={2}
      error={error}
    />
  );
}

export function RateForm({ rate, words }: { rate: string; words: ConsoleFormWords }) {
  const f = useConsoleForm(rateAction, words, { rate_invalid: "rate", note_invalid: "note" });
  return (
    <form {...f.form} className="flex flex-col gap-4">
      <Field
        name="rate"
        label={words.fields.rate ?? ""}
        hint={words.fields.rateHint}
        inputMode="decimal"
        defaultValue={rate}
        required
        error={f.errorAt("rate")}
      />
      <NoteField id="cambio-nota" words={words} error={f.errorAt("note")} />
      <Footer words={words} pending={f.pending} state={f.state} error={f.error} at={f.at} />
    </form>
  );
}

export function PriceForm({ models, words }: { models: string[]; words: ConsoleFormWords }) {
  const f = useConsoleForm(priceAction, words, {
    model_invalid: "model",
    price_invalid: "in",
    source_invalid: "source",
    note_invalid: "note",
  });
  const field = (name: string) => words.fields[name] ?? name;
  return (
    <form {...f.form} className="flex flex-col gap-4">
      <Field
        name="model"
        label={field("model")}
        hint={words.fields.modelHint}
        list="modelos-de-ia"
        required
        maxLength={61}
        autoComplete="off"
        error={f.errorAt("model")}
      />
      <datalist id="modelos-de-ia">
        {models.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="in" label={field("in")} inputMode="decimal" required error={f.errorAt("in")} />
        <Field name="out" label={field("out")} inputMode="decimal" required />
        <Field name="cacheRead" label={field("cacheRead")} inputMode="decimal" hint={words.fields.cacheHint} />
        <Field name="cacheWrite" label={field("cacheWrite")} inputMode="decimal" />
      </div>
      <Field
        name="source"
        label={field("source")}
        hint={words.fields.sourceHint}
        type="url"
        required
        maxLength={300}
        placeholder="https://"
        error={f.errorAt("source")}
      />
      <NoteField id="preco-nota" words={words} error={f.errorAt("note")} />
      <Footer words={words} pending={f.pending} state={f.state} error={f.error} at={f.at} />
    </form>
  );
}
