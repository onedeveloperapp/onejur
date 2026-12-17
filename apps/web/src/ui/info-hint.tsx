"use client";

// The hint behind the "i" (docs/PLANO.md 4.6): at most 200 characters on what a page or a card is for, behind a real
// button. It opens and closes on the button, closes with Escape or a press outside, and its text is put in a live
// region when it opens, so a reader hears it. The press reaches 44 pixels, as every control of the kit, while the
// circle drawn stays small beside the title; the balloon opens toward the side of the screen with more room and never
// wider than that room, so an "i" near a phone's right edge never pushes its words off the screen.
import { useEffect, useId, useRef, useState } from "react";

/** The margin the balloon keeps from the screen's edge. */
const EDGE = 16;

export function InfoHint({ text, openLabel, closeLabel }: { text: string; openLabel: string; closeLabel: string }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ side: "left" | "right"; room: number }>({ side: "left", room: 360 });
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
        onClick={(event) => {
          if (!open) {
            const at = event.currentTarget.getBoundingClientRect();
            const toRight = window.innerWidth - at.left - EDGE;
            const toLeft = at.right - EDGE;
            setPlace(toRight >= toLeft ? { side: "left", room: toRight } : { side: "right", room: toLeft });
          }
          setOpen((was) => !was);
        }}
        className="group -m-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
      >
        <span
          aria-hidden
          className="border-grey-200 bg-background-paper text-text-muted group-hover:bg-grey-25 inline-flex size-7 items-center justify-center rounded-full border text-sm font-bold"
        >
          i
        </span>
      </button>
      <span
        id={id}
        role="status"
        style={open ? { maxWidth: `min(22.5rem, ${Math.max(Math.floor(place.room), 160)}px)` } : undefined}
        className={
          open
            ? `bg-background-deep text-text-contrast absolute top-full z-20 mt-2 w-max rounded-md px-3.5 py-3 text-sm shadow-md ${
                place.side === "left" ? "left-0" : "right-0"
              }`
            : "sr-only"
        }
      >
        {open ? text : ""}
      </span>
    </span>
  );
}
