"use client";

// A button that opens a short list over the page (the person's menu, "Adicionar"; the product rule "a submenu never
// stays open over the page"): it opens and closes on its own button, and closes on a press outside it, on Escape (the
// focus back on the button), on choosing what it holds (a link, a button) and on reaching another page, since the
// frame stays mounted between pages. Opening one closes any other, by the press outside. Closed, the list stays on the
// page, hidden and out of the tab order, so a form inside it (signing out) is never taken off the page while it is
// sent. Open, the list slides back inside the window when its side would take it past the edge (a "⋯" near a phone's
// edge). The closest part is InfoHint, which closes the same way; it has no list.
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn.ts";

/** The least room left between an open list and the window's edge, in pixels. */
const EDGE = 8;

export function MenuButton({
  label,
  trigger,
  children,
  buttonClassName,
  panelClassName,
}: {
  /** The button's name to a reader, when what it shows is an icon or a picture; left out when `trigger` says it. */
  label?: string;
  /** What the button shows. */
  trigger: ReactNode;
  /** The list. */
  children: ReactNode;
  buttonClassName?: string;
  /**
   * The list's side, width and padding, in place of `right-0 mt-2 w-56 p-1.5` (the classes are joined as they come, so
   * a caller's width never meets the default one).
   */
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Another page reached closes it ("adjusting state when a prop changes").
  const path = usePathname();
  const [seen, setSeen] = useState(path);
  if (seen !== path) {
    setSeen(path);
    setOpen(false);
  }

  // Kept inside the window: measured once shown, before it is painted, and moved by what passes the edge.
  useLayoutEffect(() => {
    const list = panel.current;
    if (!open || !list) return;
    list.style.translate = "";
    const rect = list.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const shift = rect.right > width - EDGE ? width - EDGE - rect.right : rect.left < EDGE ? EDGE - rect.left : 0;
    if (shift !== 0) list.style.translate = `${shift}px 0`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPress = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
        className={cn("flex cursor-pointer items-center", buttonClassName)}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        hidden={!open}
        // A choice closes the list; the press goes on to the link or the form first.
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a, button")) setOpen(false);
        }}
        className={cn(
          "border-grey-100 bg-background-paper absolute top-full z-30 flex flex-col rounded-lg border shadow-lg",
          panelClassName ?? "right-0 mt-2 w-56 p-1.5",
        )}
      >
        {children}
      </div>
    </div>
  );
}
