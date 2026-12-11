// One option of a choice of many drawn as a chip (docs/PLANO.md 4.6): a checkbox the whole chip toggles, the chosen
// one in the primary's tint with a check, a fixed one (a contracted module's area) chosen and shut. The closest parts
// are Chip (a state, never a choice) and ChoiceCard (one of a few, each with a line); neither fits twenty-seven states
// or a dozen areas. A group of these sits in a fieldset with its legend.
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";

export function ToggleChip({
  children,
  className,
  ...box
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> & { name: string; children: ReactNode }) {
  return (
    <label
      className={cn(
        "border-grey-200 bg-background-paper text-text-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold select-none",
        "has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
        "has-[:disabled]:cursor-default",
        className,
      )}
    >
      <input type="checkbox" className="peer sr-only" {...box} />
      <span
        aria-hidden
        className="border-grey-300 peer-checked:border-primary peer-checked:bg-primary after:bg-background-paper flex size-4 shrink-0 items-center justify-center rounded-full border after:hidden after:size-1.5 after:rounded-full peer-checked:after:block"
      />
      <span>{children}</span>
    </label>
  );
}
