"use client";

// The one form island of the books' part "dinheiro" (docs/PLANO.md 4.6; FI-041, FI-044, FI-048, FI-049, FI-053,
// FI-064, FI-090): the server declares its fields and its words, the act is a server action bound on the server. What
// was typed stays when the act is refused (useKeptForm), the refusal is said beside its field or under the form, and
// what came of a saved act is said where the person acted: inside a side panel, the panel closes and says it beside
// the button that opened it. A field OneJur filled from a document (the terms read from the contract, FI-042) says so
// under it until somebody writes over it.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { useKeptForm } from "../../../ui/kept-form.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { usePanelSaved } from "./register-panel.tsx";

export interface MoneyFormState {
  code: string | null;
  field: string | null;
  done: boolean;
}

export interface MoneyField {
  name: string;
  label: string;
  kind: "text" | "money" | "count" | "percent" | "date" | "select";
  hint?: string;
  required?: boolean;
  value?: string;
  options?: { value: string; label: string }[];
  maxLength?: number;
  /** The mark of a value OneJur read from a document ("Lido do contrato"), said until somebody writes over it. */
  readMark?: string;
}

export interface MoneyFormWords {
  submit: string;
  working: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const INITIAL: MoneyFormState = { code: null, field: null, done: false };

const INPUT: Record<Exclude<MoneyField["kind"], "select">, { type: string; inputMode?: "decimal" | "numeric" }> = {
  text: { type: "text" },
  money: { type: "text", inputMode: "decimal" },
  count: { type: "text", inputMode: "numeric" },
  percent: { type: "text", inputMode: "decimal" },
  date: { type: "date" },
};

export function MoneyForm({
  fields,
  words,
  act,
  clearOnDone = false,
}: {
  fields: readonly MoneyField[];
  words: MoneyFormWords;
  act: (previous: MoneyFormState, form: FormData) => Promise<MoneyFormState>;
  clearOnDone?: boolean;
}) {
  const { state, pending, form } = useKeptForm(act, INITIAL, (s) => clearOnDone && s.done);
  const panelSaved = usePanelSaved();
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current === state) return;
    seen.current = state;
    if (state.done) panelSaved?.(words.saved);
  }, [state, panelSaved, words.saved]);
  const said = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const [written, setWritten] = useState<ReadonlySet<string>>(new Set());
  const hintOf = (f: MoneyField) => (f.readMark && !written.has(f.name) ? f.readMark : f.hint);
  return (
    <form {...form} className="flex flex-col gap-3">
      <div
        className="grid gap-3 sm:grid-cols-2"
        onInput={(event) => {
          const name = (event.target as HTMLInputElement).name;
          if (name && !written.has(name)) setWritten(new Set([...written, name]));
        }}
      >
        {fields.map((f) =>
          f.kind === "select" ? (
            <SelectField
              key={f.name}
              name={f.name}
              label={f.label}
              hint={f.hint}
              defaultValue={f.value ?? ""}
              options={f.options ?? []}
              required={f.required}
              error={state.field === f.name ? said : null}
            />
          ) : (
            <Field
              key={f.name}
              name={f.name}
              label={f.label}
              hint={hintOf(f)}
              defaultValue={f.value ?? ""}
              required={f.required}
              maxLength={f.maxLength ?? 120}
              type={INPUT[f.kind].type}
              inputMode={INPUT[f.kind].inputMode}
              error={state.field === f.name ? said : null}
            />
          ),
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.working : words.submit}
        </Button>
        <p role="status" className="text-text-secondary-dark text-sm">
          {pending ? null : state.done ? words.saved : said && !state.field ? said : null}
        </p>
      </div>
    </form>
  );
}
