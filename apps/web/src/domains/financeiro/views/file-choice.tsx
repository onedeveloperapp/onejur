"use client";

// The choice of a file for the books' imports (the review of 2026-12-17, financeiro-22): the browser's own button
// ("Choose File", in the browser's language) stays hidden, and the person sees "Escolher o arquivo" and the name of the
// file chosen, as the kit's ReadDocument draws its own choice. The kit has no field of a file yet; this follows its look.
import { useId, useState } from "react";
import { buttonClass } from "../../../ui/button.tsx";

export interface FileChoiceWords {
  choose: string;
  none: string;
}

export function FileChoice({
  label,
  hint,
  accept,
  disabled = false,
  chosen,
  words,
  onPick,
}: {
  label: string;
  hint?: string;
  accept: string;
  disabled?: boolean;
  /** The name of the file the screen holds, when it says it; else the last one picked here. */
  chosen?: string | null;
  words: FileChoiceWords;
  onPick: (file: File | null) => void;
}) {
  const id = useId();
  const [picked, setPicked] = useState<string | null>(null);
  const name = chosen === undefined ? picked : chosen;
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-rotulo`} className="text-text-primary text-sm font-semibold">
        {label}
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <label
          htmlFor={id}
          aria-disabled={disabled}
          className={buttonClass("outline", "sm", disabled ? "pointer-events-none opacity-60" : "cursor-pointer")}
        >
          {words.choose}
        </label>
        <span className="text-text-secondary-dark min-w-0 truncate text-sm">{name ?? words.none}</span>
      </div>
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-labelledby={`${id}-rotulo`}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          setPicked(file?.name ?? null);
          onPick(file);
        }}
      />
      {hint ? <span className="text-text-muted text-xs">{hint}</span> : null}
    </div>
  );
}
