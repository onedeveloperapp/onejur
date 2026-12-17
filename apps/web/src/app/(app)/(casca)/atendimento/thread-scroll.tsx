"use client";

// The messages of a conversation, scrolling inside its card (the review of 2026-12-17, atendimento-10): it opens on the
// newest, the message to answer, with the field to write right under it; what arrives while the person reads the end
// keeps them at the end, and never moves them while they read further up.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/** How close to the end the person still counts as reading it. */
const NEAR_END = 96;

export function ThreadScroll({ count, label, children }: { count: number; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  // Before the browser draws the first time: the conversation opens on its newest message.
  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);
  useEffect(() => {
    const el = box.current;
    if (el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [count]);
  return (
    <div
      ref={box}
      role="region"
      aria-label={label}
      tabIndex={0}
      onScroll={(event) => {
        const el = event.currentTarget;
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END;
      }}
      className="max-h-[60dvh] min-h-48 overflow-y-auto overscroll-contain"
    >
      {children}
    </div>
  );
}
