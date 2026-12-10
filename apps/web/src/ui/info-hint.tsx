"use client";

// The hint behind the "i" (docs/PLANO.md 4.6): at most 200 characters on what a page or a card is for, behind a real
// button. It opens and closes on the button, closes with Escape or a press outside, and its text is put in a live
// region when it opens, so a reader hears it.
import { useEffect, useId, useRef, useState } from "react";

export function InfoHint({ text, openLabel, closeLabel }: { text: string; openLabel: string; closeLabel: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPress = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [open]);
  return (
    <span ref={box} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? closeLabel : openLabel}
        onClick={() => setOpen((was) => !was)}
        className="border-grey-200 bg-background-paper text-text-muted hover:bg-grey-25 inline-flex size-7 cursor-pointer items-center justify-center rounded-full border text-sm font-bold"
      >
        i
      </button>
      <span
        id={id}
        role="status"
        className={
          open
            ? "bg-text-primary-dark text-text-contrast absolute top-full left-0 z-20 mt-2 w-max max-w-[min(22.5rem,80vw)] rounded-md px-3.5 py-3 text-sm shadow-md"
            : "sr-only"
        }
      >
        {open ? text : ""}
      </span>
    </span>
  );
}
