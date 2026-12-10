// A text of a few lines (docs/PLANO.md 4.6): the label above, the area under it, a hint and, when the text was
// refused, why, tied to the area so a reader hears it, as Field does for one line.
import type { ReactNode, TextareaHTMLAttributes } from "react";
import { cn } from "./cn.ts";

export interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

export function TextAreaField({ name, label, hint, error, id, className, rows = 3, ...area }: TextAreaFieldProps) {
  const areaId = id ?? `campo-${name}`;
  const hintId = hint ? `${areaId}-dica` : undefined;
  const errorId = error ? `${areaId}-erro` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={areaId} className="text-text-primary text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={areaId}
        name={name}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={[errorId, hintId].filter(Boolean).join(" ") || undefined}
        className={cn(
          "bg-background-paper text-text-primary rounded-md border px-3 py-2.5 text-base",
          error ? "border-error" : "border-grey-200",
        )}
        {...area}
      />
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
