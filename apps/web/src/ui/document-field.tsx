"use client";

// A CPF or a CNPJ (docs/PLANO.md 4.6; the product rule "semantic data never goes in a raw field"): masked as it is
// typed, "123.456.789-09" or "12.345.678/0001-95", and once it has all its digits its check digits are checked, the
// refusal said at the field before anything is sent. Eleven digits may be a CNPJ on its way, so a CPF is checked when
// the person leaves the field. It holds its own value in a form that is sent as it is, or follows a screen's state
// when given `value` and `onChange`, which hears the digits, never the mask. The closest part is PhoneField: the same
// mask over Field. The server stores the digits and checks them again; the mask is presentation.
import { formatCpfCnpj, isValidCpfCnpj, onlyDigits } from "@onejur/fields";
import { useState } from "react";
import { Field, type FieldProps } from "./field.tsx";

export function DocumentField({
  defaultValue,
  value: given,
  onChange,
  invalidMessage,
  error,
  onBlur,
  ...props
}: Omit<FieldProps, "value" | "onChange" | "defaultValue" | "type"> & {
  defaultValue?: string | null;
  /** The number the screen holds (digits or as typed): the field follows it. */
  value?: string | null;
  /** What the person typed, in digits. */
  onChange?: (digits: string) => void;
  /** What is said when every digit is typed and the check digits do not match. */
  invalidMessage: string;
}) {
  const [own, setOwn] = useState(() => formatCpfCnpj(defaultValue ?? ""));
  const [left, setLeft] = useState(false);
  const shown = given === undefined ? own : formatCpfCnpj(given ?? "");
  const digits = onlyDigits(shown);
  const complete = digits.length === 14 || (digits.length === 11 && left);
  const wrong = complete && !isValidCpfCnpj(digits);
  return (
    <Field
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={18}
      value={shown}
      error={wrong ? invalidMessage : error}
      onChange={(event) => {
        const masked = formatCpfCnpj(event.target.value);
        if (given === undefined) setOwn(masked);
        onChange?.(onlyDigits(masked));
      }}
      onBlur={(event) => {
        setLeft(true);
        onBlur?.(event);
      }}
    />
  );
}
