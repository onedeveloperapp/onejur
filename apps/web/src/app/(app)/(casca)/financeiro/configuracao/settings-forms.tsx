"use client";

// The islands of the books' settings (FI-001, FI-004 to FI-006): a person's level chosen and then saved, a raise to
// entering in the books or configuring them asked first in front of the person (the review of 2026-12-17,
// financeiro-13); an account written or changed, a category and a cost center written, each in the side panel that
// opened it, which closes once it saved and says so beside its button (financeiro-15). Each act keeps what was typed
// when it is refused.
import { useEffect, useRef, useState, useTransition } from "react";
import { usePanelSaved } from "../../../../../domains/financeiro/client.ts";
import { ConfirmButton, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { saveAccountAction, saveCategoryAction, saveCenterAction, setAccessAction, type ActState } from "../actions.ts";
import { AccountFields, accountFieldsOf, type AccountValue, type AccountWords } from "../account-fields.tsx";

/** The levels in order: a choice past "view" opens the books to entering in them, and is asked first. */
const RANK: Record<string, number> = { none: 0, costs: 1, view: 2, operate: 3, configure: 4 };

export interface AccessWords {
  save: string;
  saved: string;
  /** The question before a raise and what the raise opens, by the level raised to. */
  raise: Record<"operate" | "configure", { title: string; line: string }>;
  raiseConfirm: string;
  acts: ActsWords;
  errors: Record<string, string>;
  failed: string;
}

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
  words: AccessWords;
}) {
  const [value, setValue] = useState(level);
  const [inForce, setInForce] = useState(level);
  const [line, setLine] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = async () => {
    const result = await setAccessAction(user, value);
    if (result.code) return result;
    setInForce(value);
    setLine(words.saved);
    return result;
  };
  const raise = (value === "operate" || value === "configure") && (RANK[value] ?? 0) > (RANK[inForce] ?? 0);
  return (
    <div className="flex flex-col gap-2">
      <SelectField
        name={`level-${user}`}
        label={label}
        value={value}
        disabled={pending}
        options={options}
        onChange={(event) => {
          setValue(event.target.value);
          setLine(null);
        }}
      />
      {value !== inForce ? (
        raise ? (
          <ConfirmButton
            variant="outline"
            className="self-start"
            act={{
              key: `level-${user}`,
              label: words.save,
              title: words.raise[value as "operate" | "configure"].title,
              line: words.raise[value as "operate" | "configure"].line,
              confirm: words.raiseConfirm,
              run: save,
            }}
            words={words.acts}
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await save();
                if (result.code) setLine(words.errors[result.code] ?? words.failed);
              })
            }
          >
            {words.save}
          </Button>
        )
      ) : null}
      {line ? (
        <p role="status" className="text-text-muted text-sm">
          {line}
        </p>
      ) : null}
    </div>
  );
}

/** Once a kept form's state says it saved, the panel around it closes and says so; outside a panel, the form says it. */
function useSavedInPanel(state: ActState, saved: string): boolean {
  const panelSaved = usePanelSaved();
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current === state) return;
    seen.current = state;
    if (state.done) panelSaved?.(saved);
  }, [state, saved, panelSaved]);
  return panelSaved === null && state.done;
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
  const panelSaved = usePanelSaved();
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
          if (panelSaved) {
            panelSaved(saved);
            return;
          }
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
        <Button type="submit" disabled={pending}>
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
  const sayDone = useSavedInPanel(state, words.saved);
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
        <Button type="submit" disabled={pending}>
          {words.save}
        </Button>
        {sayDone ? (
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
  const sayDone = useSavedInPanel(state, words.saved);
  return (
    <form {...form} className="flex flex-col gap-3">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <Field
        name="name"
        label={words.name}
        defaultValue={name}
        maxLength={80}
        required
        error={state.code ? (words.errors[state.code] ?? words.failed) : null}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {words.save}
        </Button>
        {sayDone ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
