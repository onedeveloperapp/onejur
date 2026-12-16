"use client";

// The month the Funil counts (parity MK-001: the month holds the cases opened and the cards lost, while the open stages
// show today): the native choice, which goes to the page of that month at once, keeping the area. Each month's
// address comes from the server, so the island knows no rule of the page.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SelectField } from "../../../ui/select-field.tsx";

export function MonthSelect({
  label,
  value,
  months,
}: {
  label: string;
  /** The month shown, as yyyy-mm. */
  value: string;
  months: readonly { value: string; label: string; href: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <SelectField
      name="mes"
      label={label}
      value={value}
      disabled={pending}
      className="w-56"
      options={months.map((month) => ({ value: month.value, label: month.label }))}
      onChange={(event) => {
        const href = months.find((month) => month.value === event.target.value)?.href;
        if (href) start(() => router.push(href, { scroll: false }));
      }}
    />
  );
}
