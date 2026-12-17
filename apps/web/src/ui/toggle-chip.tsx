// One option of a choice of many drawn as a chip (docs/PLANO.md 4.6): a checkbox the whole chip toggles, the chosen
// one in the primary's tint with a check in a square box (a round dot reads as a choice of one), a fixed one (a
// contracted module's area, a way always open) chosen and shut, drawn muted. A long name wraps inside the chip, which
// grows with it, never past its edges on a phone. The closest parts are Chip (a state, never a choice) and ChoiceCard
// (one of a few, each with a line); neither fits twenty-seven states or a dozen areas. A group of these sits in a
// fieldset with its legend.
import { CheckIcon } from "@phosphor-icons/react/ssr";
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
        "border-grey-200 bg-background-paper text-text-primary inline-flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-left text-sm leading-snug font-semibold select-none",
        "has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
        "has-[:disabled]:text-text-secondary-dark has-[:disabled]:cursor-default",
        className,
      )}
    >
      <input type="checkbox" className="peer sr-only" {...box} />
      <span
        aria-hidden
        className="border-grey-300 peer-checked:border-primary peer-checked:bg-primary text-text-contrast flex size-4 shrink-0 items-center justify-center rounded-[0.25rem] border peer-disabled:opacity-60 peer-checked:[&>svg]:block"
      >
        <CheckIcon size={12} weight="bold" className="hidden" />
      </span>
      <span className="min-w-0">{children}</span>
    </label>
  );
}
