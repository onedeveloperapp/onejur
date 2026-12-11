"use client";

// The form of a new version of a task's text (parity IA-029): for the general text or a module's, opened on the text
// in force so the operator changes what they mean to and keeps the rest; each refusal said where it belongs, the keys
// a refused schema lost named, what was typed kept, and the line under the button saying which version was written.
import { useState } from "react";
import { Button } from "../../../../../../ui/button.tsx";
import { Field } from "../../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../../ui/kept-form.ts";
import { Notice } from "../../../../../../ui/notice.tsx";
import { SelectField } from "../../../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../../../ui/text-area-field.tsx";
import { writeTextAction, type TextFormState } from "./actions.ts";

export interface TextFormValues {
  provider: "anthropic" | "gemini";
  model: string;
  effort: string;
  maxTokens: string;
  prompt: string;
  schema: string;
}

export interface TextFormWords {
  target: string;
  provider: string;
  model: string;
  effort: string;
  tokens: string;
  prompt: string;
  schema: string;
  schemaHint: string;
  note: string;
  noteHint: string;
  save: string;
  saving: string;
  saved: string;
  lost: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, string> = {
  module_task: "target",
  provider_invalid: "provider",
  provider_without_key: "provider",
  model_invalid: "model",
  effort_invalid: "effort",
  max_tokens_invalid: "maxTokens",
  prompt_invalid: "prompt",
  schema_invalid: "schema",
  schema_lost: "schema",
  note_invalid: "note",
};

const START: TextFormState = { code: null, version: null, lost: [] };

export function TextForm({
  task,
  targets,
  values,
  efforts,
  models,
  words,
}: {
  task: string;
  targets: { value: string; label: string }[];
  values: TextFormValues;
  efforts: { value: string; label: string }[];
  models: string[];
  words: TextFormWords;
}) {
  const { state, pending, form } = useKeptForm(writeTextAction.bind(null, task), START);
  const [provider, setProvider] = useState(values.provider);
  const error = state.code
    ? state.code === "schema_lost" && state.lost.length
      ? words.lost.replace("{paths}", state.lost.map((path) => `“${path}”`).join(", "))
      : (words.errors[state.code] ?? words.failed)
    : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: string) => (at === field ? error : null);
  return (
    <form {...form} className="flex flex-col gap-4">
      <SelectField name="target" label={words.target} options={targets} error={errorAt("target")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="provider"
          label={words.provider}
          options={[
            { value: "anthropic", label: "Anthropic" },
            { value: "gemini", label: "Gemini" },
          ]}
          value={provider}
          onChange={(event) => setProvider(event.target.value === "gemini" ? "gemini" : "anthropic")}
          error={errorAt("provider")}
        />
        <Field
          name="model"
          label={words.model}
          list="modelos-da-tarefa"
          defaultValue={values.model}
          required
          maxLength={61}
          autoComplete="off"
          error={errorAt("model")}
        />
        <datalist id="modelos-da-tarefa">
          {models.map((model) => (
            <option key={model} value={model} />
          ))}
        </datalist>
        <SelectField
          name="effort"
          label={words.effort}
          options={efforts}
          defaultValue={provider === "gemini" ? "" : values.effort || "low"}
          key={provider}
          error={errorAt("effort")}
        />
        <Field
          name="maxTokens"
          label={words.tokens}
          inputMode="numeric"
          defaultValue={values.maxTokens}
          required
          error={errorAt("maxTokens")}
        />
      </div>
      <TextAreaField
        name="prompt"
        label={words.prompt}
        defaultValue={values.prompt}
        rows={14}
        required
        maxLength={100000}
        className="[&_textarea]:font-mono [&_textarea]:text-sm"
        error={errorAt("prompt")}
      />
      <TextAreaField
        name="schema"
        label={words.schema}
        hint={words.schemaHint}
        defaultValue={values.schema}
        rows={12}
        required
        spellCheck={false}
        className="[&_textarea]:font-mono [&_textarea]:text-sm"
        error={errorAt("schema")}
      />
      <TextAreaField
        id="texto-nota"
        name="note"
        label={words.note}
        hint={words.noteHint}
        rows={2}
        required
        minLength={8}
        maxLength={500}
        error={errorAt("note")}
      />
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {state.version !== null && !pending ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved.replace("{version}", String(state.version))}
          </span>
        ) : null}
      </div>
    </form>
  );
}
