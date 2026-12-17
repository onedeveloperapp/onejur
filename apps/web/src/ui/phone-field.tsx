"use client";

// A mobile number (docs/PLANO.md 4.6; the product rule "semantic data never goes in a raw field"): masked as it is
// typed, "(62) 99876-5432", tolerant of a pasted +55, with the phone's own keypad. The server stores the digits and
// checks them again; the mask is presentation. It holds its own value in a form that is sent as it is, or follows a
// screen's state when given `value` and `onChange`, which hears the digits, never the mask. With `invalidMessage`, a
// number that is not a mobile is said at the field once the person leaves it.
import { formatMobileBrInput, normalizeMobileBr, onlyDigits } from "@onejur/fields";
import { useState } from "react";
import { Field, type FieldProps } from "./field.tsx";

export function PhoneField({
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
  /** What is said when the person left a number that is not a mobile. */
  invalidMessage?: string;
}) {
  const [own, setOwn] = useState(() => formatMobileBrInput(defaultValue ?? ""));
  const [left, setLeft] = useState(false);
  const shown = given === undefined ? own : formatMobileBrInput(given ?? "");
  const verdict = normalizeMobileBr(shown);
  const wrong = Boolean(invalidMessage) && left && !verdict.ok && verdict.reason !== "empty";
  return (
    <Field
      {...props}
      type="tel"
      inputMode="tel"
      autoComplete="tel-national"
      placeholder="(00) 00000-0000"
      value={shown}
      error={wrong ? invalidMessage : error}
      onChange={(event) => {
        const masked = formatMobileBrInput(event.target.value);
        if (given === undefined) setOwn(masked);
        setLeft(false);
        onChange?.(onlyDigits(masked));
      }}
      onBlur={(event) => {
        setLeft(true);
        onBlur?.(event);
      }}
    />
  );
}
