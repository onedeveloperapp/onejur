"use client";

// A CEP (docs/PLANO.md 4.6; the product rule of the CEP's address): masked as it is typed, "74000-000", and once its
// eight digits are typed, different from the CEP the form opened with, the address is asked (onComplete). The form
// fills the fields it finds and keeps them editable; a CEP with no answer never stops the form.
import { formatCep, onlyDigits } from "@onejur/fields";
import { useState } from "react";
import { Field, type FieldProps } from "./field.tsx";

export function CepField({
  defaultValue,
  onComplete,
  ...props
}: Omit<FieldProps, "value" | "onChange" | "defaultValue" | "type"> & {
  defaultValue?: string | null;
  onComplete?: (cep: string) => void;
}) {
  const [opened] = useState(() => onlyDigits(defaultValue ?? ""));
  const [value, setValue] = useState(() => formatCep(defaultValue ?? ""));
  return (
    <Field
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="postal-code"
      placeholder="00000-000"
      value={value}
      onChange={(event) => {
        const next = formatCep(event.target.value);
        const digits = onlyDigits(next);
        if (digits.length === 8 && digits !== onlyDigits(value) && digits !== opened) onComplete?.(digits);
        setValue(next);
      }}
    />
  );
}
