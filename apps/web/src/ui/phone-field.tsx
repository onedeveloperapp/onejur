"use client";

// A mobile number (docs/PLANO.md 4.6; the product rule "semantic data never goes in a raw field"): masked as it is
// typed, "(62) 99876-5432", tolerant of a pasted +55, with the phone's own keypad. The server stores the digits and
// checks them again; the mask is presentation.
import { formatMobileBrInput } from "@onejur/fields";
import { useState } from "react";
import { Field, type FieldProps } from "./field.tsx";

export function PhoneField({
  defaultValue,
  ...props
}: Omit<FieldProps, "value" | "onChange" | "defaultValue" | "type"> & { defaultValue?: string | null }) {
  const [value, setValue] = useState(() => formatMobileBrInput(defaultValue ?? ""));
  return (
    <Field
      {...props}
      type="tel"
      inputMode="tel"
      autoComplete="tel-national"
      placeholder="(00) 00000-0000"
      value={value}
      onChange={(event) => setValue(formatMobileBrInput(event.target.value))}
    />
  );
}
