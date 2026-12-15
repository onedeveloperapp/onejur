"use client";

// The fields of an account of the firm (FI-006), shared by the opening of the books and the settings: the kind, the
// name, the bank, the last digits of its number (never more), the balance on the books' first day, and, for a card,
// the days its bill closes and falls due. Pure fields: the form around them sends.
import { useState } from "react";
import { centsOf } from "../../../../domains/financeiro/client.ts";
import { Field } from "../../../../ui/field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";

export interface AccountWords {
  kind: string;
  kinds: Record<"bank" | "cash" | "card" | "receiving" | "custody", string>;
  name: string;
  institution: string;
  tail: string;
  tailHint: string;
  opening: string;
  closing: string;
  due: string;
}

export interface AccountValue {
  kind: "bank" | "cash" | "card" | "receiving" | "custody";
  name: string;
  institution: string;
  number_tail: string;
  opening: string;
  closing_day: string;
  due_day: string;
}

export const NEW_ACCOUNT: AccountValue = {
  kind: "bank",
  name: "",
  institution: "",
  number_tail: "",
  opening: "",
  closing_day: "",
  due_day: "",
};

/** The fields as the command takes them, or the name of the field that is not right. */
export function accountFieldsOf(form: FormData):
  | {
      ok: true;
      fields: {
        kind: string;
        name: string;
        institution: string;
        number_tail: string;
        opening_cents: number;
        closing_day: number | null;
        due_day: number | null;
      };
    }
  | { ok: false; field: string } {
  const get = (key: string) => String(form.get(key) ?? "").trim();
  const openingText = get("opening");
  const negative = openingText.startsWith("-");
  const openingCents =
    openingText === "" || /^-?0+([.,]0+)?$/u.test(openingText) ? 0 : centsOf(openingText.replace(/^-/u, ""));
  if (openingCents === null) return { ok: false, field: "opening_cents" };
  const day = (key: string) => (get(key) === "" ? null : Number.parseInt(get(key), 10));
  return {
    ok: true,
    fields: {
      kind: get("kind"),
      name: get("name"),
      institution: get("institution"),
      number_tail: get("number_tail"),
      opening_cents: negative ? -openingCents : openingCents,
      closing_day: day("closing_day"),
      due_day: day("due_day"),
    },
  };
}

export function AccountFields({
  value,
  words,
  errors,
}: {
  value: AccountValue;
  words: AccountWords;
  /** The refusal's words beside the field it names. */
  errors: Partial<Record<string, string>>;
}) {
  const [kind, setKind] = useState(value.kind);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        name="kind"
        label={words.kind}
        value={kind}
        onChange={(event) => setKind(event.target.value as AccountValue["kind"])}
        options={(["bank", "cash", "card", "receiving", "custody"] as const).map((k) => ({
          value: k,
          label: words.kinds[k],
        }))}
        error={errors.kind}
      />
      <Field name="name" label={words.name} defaultValue={value.name} maxLength={80} required error={errors.name} />
      {kind === "cash" ? null : (
        <>
          <Field
            name="institution"
            label={words.institution}
            defaultValue={value.institution}
            maxLength={80}
            error={errors.institution}
          />
          <Field
            name="number_tail"
            label={words.tail}
            hint={words.tailHint}
            defaultValue={value.number_tail}
            maxLength={8}
            inputMode="numeric"
            error={errors.number_tail}
          />
        </>
      )}
      <Field
        name="opening"
        label={words.opening}
        defaultValue={value.opening}
        inputMode="decimal"
        placeholder="0,00"
        error={errors.opening_cents}
      />
      {kind === "card" ? (
        <>
          <Field
            name="closing_day"
            label={words.closing}
            type="number"
            min={1}
            max={31}
            defaultValue={value.closing_day}
            error={errors.days}
          />
          <Field name="due_day" label={words.due} type="number" min={1} max={31} defaultValue={value.due_day} />
        </>
      ) : null}
    </div>
  );
}
