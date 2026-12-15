"use client";

// A field that types, one after the other, what OneJur is doing (parity SP-001, SP-016): each phrase typed in about a
// second and a half, held two seconds, erased in half a second. One pass, then it rests on the last phrase, typed
// whole; a button pauses it and plays it again. A screen reader reads the whole list at once (the field itself is
// hidden from it), and with less motion asked the first phrase stands still. The words come from the server.
import { useEffect, useRef, useState } from "react";
import type { TypingLineProps } from "../../../domains/site/index.ts";
import { AutoplayButton } from "./autoplay-button.tsx";
import { prefersReducedMotion, watchEntry } from "./motion.ts";

/** Milliseconds to type a phrase, to hold it, and to erase it. */
const TYPE_MS = 1500;
const HOLD_MS = 2000;
const ERASE_MS = 500;

type Phase = "typing" | "holding" | "erasing";

export function TypingLine({ label, icon, phrases, listLabel, pauseLabel, playLabel }: TypingLineProps) {
  const root = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [chars, setChars] = useState(phrases[0]?.length ?? 0);
  const [phase, setPhase] = useState<Phase>("holding");
  const [running, setRunning] = useState(false);

  // Start once the field reaches the screen, from an empty field; never with less motion asked.
  useEffect(() => {
    const element = root.current;
    if (!element || prefersReducedMotion()) return undefined;
    const start = () => {
      setChars(0);
      setPhase("typing");
      setRunning(true);
    };
    return watchEntry(element, {
      onPlaced: (position) => {
        if (position === "visible") start();
      },
      onEnter: start,
    });
  }, []);

  // Each step of the pass is a timer, so the state changes only when one fires.
  useEffect(() => {
    if (!running) return undefined;
    const phrase = phrases[index] ?? "";
    const last = index >= phrases.length - 1;
    let wait: number;
    let next: () => void;
    if (phase === "typing") {
      const done = chars >= phrase.length;
      wait = done ? 0 : TYPE_MS / phrase.length;
      next = done ? () => setPhase("holding") : () => setChars(chars + 1);
    } else if (phase === "holding") {
      // The last phrase rests, typed whole: the pass is over.
      wait = last ? 0 : HOLD_MS;
      next = last ? () => setRunning(false) : () => setPhase("erasing");
    } else if (chars > 0) {
      wait = ERASE_MS / phrase.length;
      next = () => setChars(chars - 1);
    } else {
      wait = 150;
      next = () => {
        setIndex(index + 1);
        setPhase("typing");
      };
    }
    const timer = window.setTimeout(next, wait);
    return () => window.clearTimeout(timer);
  }, [running, phase, chars, index, phrases]);

  const toggle = () => {
    if (running) {
      setRunning(false);
      return;
    }
    // Played after the pass ended: from the first phrase again.
    if (index >= phrases.length - 1 && phase === "holding") {
      setIndex(0);
      setChars(0);
      setPhase("typing");
    }
    setRunning(true);
  };

  const shown = (phrases[index] ?? "").slice(0, chars);

  return (
    <div
      ref={root}
      className="border-grey-100 bg-background-paper shadow-darker-sm flex items-start gap-3 rounded-2xl border py-2 pr-2 pl-4 sm:items-center"
    >
      <span aria-hidden className="text-primary mt-2 flex flex-none sm:mt-0">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-text-secondary text-xs font-bold">{label}</span>
        {/* Two lines kept on a phone, one from sm: a phrase wraps instead of being cut, and the panel under the field
            never moves while a phrase is typed or erased. */}
        <span aria-hidden className="text-text-primary min-h-12 text-sm leading-6 sm:min-h-6">
          {shown}
          <span className="bg-primary ml-0.5 inline-block h-4 w-0.5 align-middle" />
        </span>
        <ul aria-label={listLabel} className="sr-only">
          {phrases.map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      </div>
      <AutoplayButton running={running} onToggle={toggle} pauseLabel={pauseLabel} playLabel={playLabel} />
    </div>
  );
}
