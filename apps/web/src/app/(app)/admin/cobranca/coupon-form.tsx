"use client";

// The form of a coupon in the operator's console (D6; parity ID-056): a new coupon, or the one chosen in the list,
// whose code is shown and never changes. Each refusal is said where it belongs and what was typed stays; once saved,
// the line under the button says what came of it.
import { useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { saveCouponAction } from "./actions.ts";

export interface CouponValues {
  code: string;
  kind: "percent" | "amount";
  value: string;
  plans: string[];
  charges: string;
  maxUses: string;
  /** The last day, YYYY-MM-DD in Brasília, or "". */
  until: string;
  active: boolean;
  note: string;
}

export interface CouponFormWords {
  code: string;
  codeHint: string;
  kind: string;
  kindPercent: string;
  kindAmount: string;
  value: string;
  valueHint: string;
  plans: string;
  plansHint: string;
  charges: string;
  chargesHint: string;
  maxUses: string;
  maxUsesHint: string;
  until: string;
  active: string;
  note: string;
  noteHint: string;
  save: string;
  saving: string;
  saved: Record<string, string>;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, string> = {
  code_invalid: "code",
  discount_invalid: "value",
  plans_invalid: "plans",
  charges_invalid: "charges",
  uses_invalid: "maxUses",
  until_invalid: "until",
  note_invalid: "note",
};

export function CouponForm({
  values,
  editing,
  plans,
  words,
}: {
  values: CouponValues;
  editing: boolean;
  plans: readonly { key: string; name: string }[];
  words: CouponFormWords;
}) {
  const { state, pending, form } = useKeptForm(saveCouponAction, { code: null, outcome: null });
  const [kind, setKind] = useState(values.kind);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: string) => (at === field ? error : null);
  return (
    <form {...form} className="flex flex-col gap-4">
      {editing ? (
        <>
          <input type="hidden" name="code" value={values.code} />
          <Field name="code-shown" label={words.code} value={values.code} readOnly disabled />
        </>
      ) : (
        <Field
          name="code"
          label={words.code}
          hint={words.codeHint}
          defaultValue={values.code}
          required
          maxLength={40}
          autoCapitalize="characters"
          className="[&_input]:uppercase"
          error={errorAt("code")}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="kind"
          label={words.kind}
          value={kind}
          onChange={(event) => setKind(event.target.value === "amount" ? "amount" : "percent")}
          options={[
            { value: "percent", label: words.kindPercent },
            { value: "amount", label: words.kindAmount },
          ]}
        />
        <Field
          name="value"
          label={words.value}
          hint={words.valueHint}
          inputMode={kind === "percent" ? "numeric" : "decimal"}
          defaultValue={values.value}
          required
          error={errorAt("value")}
        />
      </div>
      {plans.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-text-primary text-sm font-semibold">{words.plans}</legend>
          <p className="text-text-muted text-xs">{words.plansHint}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {plans.map((plan) => (
              <label key={plan.key} className="text-text-primary flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="plans"
                  value={plan.key}
                  defaultChecked={values.plans.includes(plan.key)}
                  className="accent-primary size-4"
                />
                {plan.name}
              </label>
            ))}
          </div>
          {errorAt("plans") ? <Notice tone="error">{error}</Notice> : null}
        </fieldset>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          name="charges"
          label={words.charges}
          hint={words.chargesHint}
          inputMode="numeric"
          defaultValue={values.charges}
          error={errorAt("charges")}
        />
        <Field
          name="maxUses"
          label={words.maxUses}
          hint={words.maxUsesHint}
          inputMode="numeric"
          defaultValue={values.maxUses}
          error={errorAt("maxUses")}
        />
        <Field name="until" type="date" label={words.until} defaultValue={values.until} error={errorAt("until")} />
      </div>
      <TextAreaField
        name="note"
        label={words.note}
        hint={words.noteHint}
        defaultValue={values.note}
        required
        maxLength={500}
        rows={2}
        error={errorAt("note")}
      />
      <label className="text-text-primary flex items-center gap-2.5 text-sm font-semibold">
        <input type="checkbox" name="active" defaultChecked={values.active} className="accent-primary size-4" />
        {words.active}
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
