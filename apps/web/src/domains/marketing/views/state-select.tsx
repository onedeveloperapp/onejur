"use client";

// The state the Radar shows (parity MK-067): the native choice, which goes to that state's address at once, or to the
// whole country. Each address comes from the server, so the island knows no rule of the page.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SelectField } from "../../../ui/select-field.tsx";

export function StateSelect({
  label,
  value,
  options,
}: {
  label: string;
  /** The state shown, or "" for the whole country. */
  value: string;
  options: readonly { value: string; label: string; href: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <SelectField
      name="uf"
      label={label}
      value={value}
      disabled={pending}
      className="w-64 max-w-full"
      options={options.map((option) => ({ value: option.value, label: option.label }))}
      onChange={(event) => {
        const href = options.find((option) => option.value === event.target.value)?.href;
        if (href) start(() => router.push(href, { scroll: false }));
      }}
    />
  );
}
