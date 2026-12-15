"use client";

// The one watcher of the home's reveals (parity SP-016): it finds every block marked by <Reveal>, hides the ones that
// start below the fold and lets each rise once when it reaches 85% of the screen, on the page's one shared observer.
// The motion itself is CSS (home.css): this island only moves an attribute. Nothing runs with less motion asked.
import { useEffect } from "react";
import { prefersReducedMotion, watchEntry } from "./motion.ts";

/** The longest a rise takes, before the block is left alone again (the motion token's 800 ms, and a margin). */
const RISE_MS = 900;

export function RevealWatcher() {
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timers: number[] = [];
    const stops = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).map((block) =>
      watchEntry(block, {
        onPlaced: (position) => {
          if (position === "below") block.dataset.reveal = "hidden";
        },
        onEnter: () => {
          const stagger = Number(block.dataset.revealStagger ?? 0);
          const children = stagger > 0 ? Array.from(block.children) : [];
          children.forEach((child, index) => (child as HTMLElement).style.setProperty("--reveal-i", String(index)));
          block.dataset.reveal = "shown";
          // Arrived: the block gets its own transitions back.
          const wait = RISE_MS + stagger * 1000 * Math.max(children.length - 1, 0);
          timers.push(window.setTimeout(() => (block.dataset.reveal = "done"), wait));
        },
      }),
    );
    return () => {
      for (const stop of stops) stop();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);
  return null;
}
