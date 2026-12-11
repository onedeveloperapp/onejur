"use client";

// A CPF or a CNPJ (docs/PLANO.md 4.6; the product rule "semantic data never goes in a raw field"): masked as it is
// typed, "123.456.789-09" or "12.345.678/0001-95", and once it has all its digits its check digits are checked, the
// refusal said at the field before anything is sent. Eleven digits may be a CNPJ on its way, so a CPF is checked when
// the person leaves the field. The closest part is PhoneField: the same mask over Field. The
// server stores the digits and checks them again; the mask is presentation.
import { formatCpfCnpj, isValidCpfCnpj, onlyDigits } from "@onejur/fields";
import { useState } from "react";
import { Field, type FieldProps } from "./field.tsx";

export function DocumentField({
  defaultValue,
  invalidMessage,
  error,
  ...props
}: Omit<FieldProps, "value" | "onChange" | "defaultValue" | "type"> & {
  defaultValue?: string | null;
  /** What is said when every digit is typed and the check digits do not match. */
  invalidMessage: string;
}) {
  const [value, setValue] = useState(() => formatCpfCnpj(defaultValue ?? ""));
  const [left, setLeft] = useState(false);
  const digits = onlyDigits(value);
  const complete = digits.length === 14 || (digits.length === 11 && left);
  const wrong = complete && !isValidCpfCnpj(digits);
  return (
    <Field
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={18}
      value={value}
      error={wrong ? invalidMessage : error}
      onChange={(event) => setValue(formatCpfCnpj(event.target.value))}
      onBlur={() => setLeft(true)}
    />
  );
}
