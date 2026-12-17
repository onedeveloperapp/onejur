"use client";

// The six digits of an authenticator (parity ID-007, ID-008): one field that a phone fills from its keyboard of
// numbers or from the code it read, the digits spaced as six boxes would be, tied to its error like Field. A code
// verifies on its last digit (the product rule): typed or pasted, with spaces or a dash, it keeps only the digits and
// sends its form once the sixth is in, once per code, so the person never hunts for "Confirmar" under a phone's
// keyboard. A wrong code is cleared by its form for a new try, and the next six digits send again.
import { useRef } from "react";
import { Field } from "./field.tsx";

const DIGITS = 6;

export function CodeField({
  name = "code",
  label,
  error,
  busy = false,
}: {
  name?: string;
  label: string;
  error?: string | null;
  /** While the code is checked: the field waits, and a press of a key changes nothing. */
  busy?: boolean;
}) {
  const sent = useRef<string | null>(null);
  return (
    <Field
      name={name}
      label={label}
      error={error}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      required
      autoFocus
      readOnly={busy}
      aria-busy={busy || undefined}
      onInput={(event) => {
        const input = event.currentTarget;
        const digits = input.value.replace(/\D/gu, "").slice(0, DIGITS);
        if (digits !== input.value) input.value = digits;
        if (digits.length < DIGITS) {
          sent.current = null;
          return;
        }
        if (sent.current === digits) return;
        sent.current = digits;
        input.form?.requestSubmit();
      }}
      className="[&_input]:font-mono [&_input]:text-xl [&_input]:tracking-[0.5em]"
    />
  );
}
