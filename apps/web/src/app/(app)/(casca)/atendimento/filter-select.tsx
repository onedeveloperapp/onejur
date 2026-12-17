"use client";

// A filter of the attendance's list, applied as it is chosen (the review of 2026-12-17, atendimento-13): it sends its
// own form, which keeps the search, the view and the other filters, and the page reads the list again.
import type { SelectHTMLAttributes } from "react";

export function FilterSelect({
  label,
  options,
  ...select
}: SelectHTMLAttributes<HTMLSelectElement> & {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
}) {
  const id = `atendimento-${select.name}`;
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-text-primary text-sm font-semibold">
        {label}
      </label>
      <select
        id={id}
        {...select}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="border-grey-200 bg-background-paper text-text-primary h-11 min-w-0 rounded-md border px-3 text-base"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}
