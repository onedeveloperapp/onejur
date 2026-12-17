// A field of a form (docs/PLANO.md 4.6; the canvas's "CPF do cliente"): the label above, the input at 44 pixels, a hint
// under it and, when the value was refused, why, tied to the input so a reader hears it. A semantic field (a CPF, a
// phone, money) wraps this with its mask and its check.
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

export function Field({ name, label, hint, error, id, className, ...input }: FieldProps) {
  const inputId = id ?? `campo-${name}`;
  const hintId = hint ? `${inputId}-dica` : undefined;
  const errorId = error ? `${inputId}-erro` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-text-primary text-sm font-semibold">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={[errorId, hintId].filter(Boolean).join(" ") || undefined}
        className={cn(
          "bg-background-paper text-text-primary h-11 rounded-md border px-3 text-base",
          error ? "border-error" : "border-grey-200",
        )}
        {...input}
      />
      {error ? (
        <p id={errorId} className="text-text-primary flex items-center gap-1.5 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {error}
        </p>
      ) : null}
      {hint ? (
        // A div, so a hint may hold a list (the rules of a new password) without breaking the paragraph's markup.
        <div id={hintId} className="text-text-muted text-xs">
          {hint}
        </div>
      ) : null}
    </div>
  );
}
