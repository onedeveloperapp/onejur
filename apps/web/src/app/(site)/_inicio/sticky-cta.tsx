"use client";

// The page's main action fixed at the foot of a phone's screen, with the same words (parity SP-001, SP-016), shown once
// the top's buttons (`[data-hero-actions]`) left the screen upward, for the rest of the page. Phones only. So that it
// never covers the last line of the site, it adds its own height of the deep band after the footer, at the end of the
// page. While hidden it is inert, so the keyboard never lands on it; less motion asked shows it with no slide.
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { buttonClass } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import type { StickyCtaProps } from "../../../domains/site/index.ts";

const never = () => () => {};

export function StickyCta({ href, label }: StickyCtaProps) {
  const [pastHero, setPastHero] = useState(false);
  // True once in the browser, false on the server: the room after the footer is added only where a body exists.
  const mounted = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

  useEffect(() => {
    const hero = document.querySelector("[data-hero-actions]");
    if (!hero) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setPastHero(entry.isIntersecting === false && entry.boundingClientRect.bottom < 0);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        inert={pastHero === false}
        aria-hidden={pastHero === false}
        className={cn(
          "border-grey-100 bg-background-paper shadow-darker-md fixed inset-x-3 bottom-3 z-40 rounded-2xl border p-2 md:hidden",
          "motion-safe:transition-[translate,opacity] motion-safe:duration-200",
          pastHero ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-[150%] opacity-0",
        )}
      >
        <Link href={href} className={buttonClass("primary", "md", "w-full")}>
          {label}
        </Link>
      </div>
      {mounted ? createPortal(<div aria-hidden className="bg-background-deep h-20 md:hidden" />, document.body) : null}
    </>
  );
}
