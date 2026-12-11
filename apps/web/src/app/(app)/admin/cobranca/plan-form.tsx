"use client";

// The form of a plan in the operator's console (parity ID-047, ID-056): a new plan, or the one chosen in the list,
// whose key is shown and never changes. Each refusal is said where it belongs and what was typed stays; once saved,
// the line under the button says what came of it.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { savePlanAction } from "./actions.ts";

export interface PlanValues {
  key: string;
  name: string;
  monthly: string;
  yearly: string;
  seats: string;
  position: string;
  onSale: boolean;
  /** The limits the form does not show, kept as they are. */
  kept: string;
}

export interface PlanFormWords {
  key: string;
  keyHint: string;
  name: string;
  monthly: string;
  yearly: string;
  priceHint: string;
  seats: string;
  position: string;
  onSale: string;
  save: string;
  saving: string;
  saved: Record<string, string>;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, string> = {
  invalid: "key",
  name_invalid: "name",
  price_invalid: "monthly",
  price_missing: "monthly",
  limits_invalid: "seats",
};

export function PlanForm({ values, editing, words }: { values: PlanValues; editing: boolean; words: PlanFormWords }) {
  const { state, pending, form } = useKeptForm(savePlanAction, { code: null, outcome: null });
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: string) => (at === field ? error : null);
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="kept" value={values.kept} />
      <div className="grid gap-4 sm:grid-cols-2">
        {editing ? (
          <>
            <input type="hidden" name="key" value={values.key} />
            <Field name="key-shown" label={words.key} value={values.key} readOnly disabled />
          </>
        ) : (
          <Field
            name="key"
            label={words.key}
            hint={words.keyHint}
            defaultValue={values.key}
            required
            maxLength={31}
            pattern="[a-z][a-z0-9_]{1,30}"
            error={errorAt("key")}
          />
        )}
        <Field
          name="name"
          label={words.name}
          defaultValue={values.name}
          required
          maxLength={60}
          error={errorAt("name")}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="monthly"
          label={words.monthly}
          hint={words.priceHint}
          inputMode="decimal"
          defaultValue={values.monthly}
          error={errorAt("monthly")}
        />
        <Field name="yearly" label={words.yearly} inputMode="decimal" defaultValue={values.yearly} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="seats"
          label={words.seats}
          inputMode="numeric"
          defaultValue={values.seats}
          required
          error={errorAt("seats")}
        />
        <Field name="position" label={words.position} inputMode="numeric" defaultValue={values.position} />
      </div>
      <label className="text-text-primary flex items-center gap-2.5 text-sm font-semibold">
        <input type="checkbox" name="onSale" defaultChecked={values.onSale} className="accent-primary size-4" />
        {words.onSale}
      </label>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {state.outcome && !pending ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved[state.outcome] ?? words.saved.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
