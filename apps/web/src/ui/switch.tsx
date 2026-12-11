// A yes or no that reads as a sentence (docs/PLANO.md 4.6): a checkbox with the role of a switch, its words beside it
// and one line under them. It saves nothing by itself: the form it is in, or the act beside it, does. The closest
// part is ToggleChip (one of many options); a switch is one decision of its own.
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";

export function Switch({
  label,
  hint,
  error,
  className,
  ...box
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label className="flex cursor-pointer items-start gap-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
        <input
          type="checkbox"
          role="switch"
          className="peer sr-only"
          aria-invalid={error ? true : undefined}
          {...box}
        />
        <span
          aria-hidden
          className="bg-grey-200 peer-checked:bg-primary peer-focus-visible:outline-primary after:bg-background-paper relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:transition-transform peer-checked:after:translate-x-5"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-text-primary font-semibold">{label}</span>
          {hint ? <span className="text-text-muted text-sm">{hint}</span> : null}
        </span>
      </label>
      {error ? (
        <p className="text-text-primary flex items-center gap-1.5 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
