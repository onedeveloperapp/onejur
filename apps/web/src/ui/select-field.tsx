// A choice among a few fixed options (docs/PLANO.md 4.6, Select): the native select, so it works with no script and a
// phone shows its own list, at the height and in the border of Field. A long list that needs search is a Combobox.
import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "./cn.ts";

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  /** The first line, with no value, when nothing is chosen yet. */
  placeholder?: string;
  /** A line under the choice, as Field's: what it is for, or that it was read from a document. */
  hint?: ReactNode;
  error?: string | null;
}

export function SelectField({
  name,
  label,
  options,
  placeholder,
  hint,
  error,
  id,
  className,
  ...select
}: SelectFieldProps) {
  const selectId = id ?? `campo-${name}`;
  const hintId = hint ? `${selectId}-dica` : undefined;
  const errorId = error ? `${selectId}-erro` : undefined;
  return (
    <div className={cn("flex max-w-full min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={selectId} className="text-text-primary text-sm font-semibold">
        {label}
      </label>
      <select
        id={selectId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={[errorId, hintId].filter(Boolean).join(" ") || undefined}
        className={cn(
          // A long option never pushes the field past its container on a phone.
          "bg-background-paper text-text-primary h-11 max-w-full min-w-0 rounded-md border px-3 text-base",
          error ? "border-error" : "border-grey-200",
        )}
        {...select}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={errorId} className="text-text-primary flex items-center gap-1.5 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-text-muted text-xs">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
