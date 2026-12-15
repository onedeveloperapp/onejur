"use client";

// The islands of the books' settings (FI-001, FI-004 to FI-006): a person's level chosen in place, an account written
// or changed, a category and a cost center written. Each act says its outcome in its own line and keeps what was typed
// when it is refused.
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { saveAccountAction, saveCategoryAction, saveCenterAction, setAccessAction, type ActState } from "../actions.ts";
import { AccountFields, accountFieldsOf, type AccountValue, type AccountWords } from "../account-fields.tsx";

export function AccessSelect({
  user,
  level,
  label,
  options,
  words,
}: {
  user: string;
  level: string;
  label: string;
  options: { value: string; label: string }[];
  words: { saved: string; errors: Record<string, string>; failed: string };
}) {
  const [value, setValue] = useState(level);
  const [line, setLine] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <SelectField
        name={`level-${user}`}
        label={label}
        value={value}
        disabled={pending}
        options={options}
        onChange={(event) => {
          const next = event.target.value;
          const before = value;
          setValue(next);
          start(async () => {
            const result = await setAccessAction(user, next);
            if (result.code) {
              setValue(before);
              setLine(words.errors[result.code] ?? words.failed);
            } else {
              setLine(words.saved);
            }
          });
        }}
      />
      {line ? (
        <p role="status" className="text-text-muted text-sm">
          {line}
        </p>
      ) : null}
    </div>
  );
}

export function AccountEditor({
  id,
  value,
  words,
  save,
  saved,
  errors: refusals,
  failed,
}: {
  id: string | null;
  value: AccountValue;
  words: AccountWords;
  save: string;
  saved: string;
  errors: Record<string, string>;
  failed: string;
}) {
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const read = accountFieldsOf(new FormData(form));
        if (!read.ok) {
          setError({ field: read.field, text: refusals[read.field] ?? failed });
          return;
        }
        start(async () => {
          const result = await saveAccountAction(id, read.fields);
          if (result.code) {
            setError({ field: result.code, text: refusals[result.code] ?? failed });
            setLine(null);
            return;
          }
          setError(null);
          setLine(saved);
          if (!id) form.reset();
        });
      }}
    >
      <AccountFields value={value} words={words} errors={error ? { [error.field]: error.text } : {}} />
      {error && !["kind", "name", "institution", "number_tail", "opening_cents", "days"].includes(error.field) ? (
        <p role="alert" className="text-text-primary text-sm">
          {error.text}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {save}
        </Button>
        {line ? (
          <span role="status" className="text-text-muted text-sm">
            {line}
          </span>
        ) : null}
      </div>
    </form>
  );
}

const STATE: ActState = { code: null, done: false };

export function CategoryForm({
  id,
  value,
  words,
}: {
  id: string | null;
  value: { kind: string; name: string; dre: string; dfc: string };
  words: {
    kind: string;
    kinds: { value: string; label: string }[];
    name: string;
    dre: string;
    dres: { value: string; label: string }[];
    dfc: string;
    dfcs: { value: string; label: string }[];
    save: string;
    saved: string;
    errors: Record<string, string>;
    failed: string;
  };
}) {
  const { state, pending, form } = useKeptForm(saveCategoryAction, STATE, (s) => s.done && !id);
  const said = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-3">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          name="kind"
          label={words.kind}
          options={words.kinds}
          defaultValue={value.kind}
          error={state.code === "kind" ? said : null}
        />
        <Field
          name="name"
          label={words.name}
          defaultValue={value.name}
          maxLength={80}
          required
          error={state.code === "name" ? said : null}
        />
        <SelectField name="dre" label={words.dre} options={words.dres} defaultValue={value.dre} />
        <SelectField name="dfc" label={words.dfc} options={words.dfcs} defaultValue={value.dfc} />
      </div>
      {said && state.code !== "kind" && state.code !== "name" ? (
        <p role="alert" className="text-text-primary text-sm">
          {said}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {words.save}
        </Button>
        {state.done ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export function CenterForm({
  id,
  name,
  words,
}: {
  id: string | null;
  name: string;
  words: { name: string; save: string; saved: string; errors: Record<string, string>; failed: string };
}) {
  const { state, pending, form } = useKeptForm(saveCenterAction, STATE, (s) => s.done && !id);
  return (
    <form {...form} className="flex flex-wrap items-end gap-3">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <Field
        name="name"
        label={words.name}
        defaultValue={name}
        maxLength={80}
        required
        className="min-w-56 flex-1"
        error={state.code ? (words.errors[state.code] ?? words.failed) : null}
      />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {words.save}
      </Button>
      {state.done ? (
        <span role="status" className="text-text-muted text-sm">
          {words.saved}
        </span>
      ) : null}
    </form>
  );
}
