// The six digits of an authenticator (parity ID-007, ID-008): one field that a phone fills from its keyboard of
// numbers or from the code it read, the digits spaced as six boxes would be, tied to its error like Field.
import { Field } from "./field.tsx";

export function CodeField({ name = "code", label, error }: { name?: string; label: string; error?: string | null }) {
  return (
    <Field
      name={name}
      label={label}
      error={error}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      autoFocus
      className="[&_input]:font-mono [&_input]:text-xl [&_input]:tracking-[0.5em]"
    />
  );
}
