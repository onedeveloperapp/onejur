"use client";

// The tabs of a case (caso-2 of the review of 2026-12-17), in the order of the case's way, under the top that does not
// change: each says what waits the firm in it, counted by the top's lines. The page opens on ?aba=, else where the firm
// is asked something first, else on the tab of the case's step. Every panel stays mounted and hidden, so nothing typed
// in one is lost when another opens. A link to a card ("#papeis", from the top, the bell or the sheet) opens the card's
// tab and brings the card into view with the focus on it; the tab chosen goes to the address, so a reload keeps it.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../../../../ui/cn.ts";

export interface CaseTabSpec {
  key: string;
  label: string;
  /** What waits the firm in it, counted; 0 shows nothing. */
  marks: number;
  /** The count in words, for a reader. */
  marksLabel: string | null;
  panel: ReactNode;
}

export function CaseTabs({
  label,
  tabs,
  first,
  cards,
}: {
  label: string;
  tabs: CaseTabSpec[];
  first: string;
  /** The tab each card lives in, by the card's id. */
  cards: Record<string, string>;
}) {
  const [active, setActive] = useState(first);
  const list = useRef<HTMLDivElement>(null);

  const choose = useCallback((key: string) => {
    setActive(key);
    const url = new URL(window.location.href);
    url.searchParams.set("aba", key);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const showCard = useCallback(
    (id: string) => {
      const tab = cards[id];
      if (!tab) return false;
      setActive(tab);
      const url = new URL(window.location.href);
      url.searchParams.set("aba", tab);
      url.hash = id;
      window.history.replaceState(window.history.state, "", url);
      // The panel is shown on the next paint; the card is then brought into view with the focus on it.
      requestAnimationFrame(() => {
        const card = document.getElementById(id);
        if (!card) return;
        if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
        card.scrollIntoView({ block: "start", behavior: "smooth" });
        card.focus({ preventScroll: true });
      });
      return true;
    },
    [cards],
  );

  useEffect(() => {
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) showCard(id);
    };
    fromHash();
    // A link to a card on the page opens its tab, even when the address already names that card.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href^='#']");
      if (!anchor) return;
      const id = decodeURIComponent((anchor.getAttribute("href") ?? "").slice(1));
      if (id && showCard(id)) event.preventDefault();
    };
    window.addEventListener("hashchange", fromHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      document.removeEventListener("click", onClick);
    };
  }, [showCard]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((tab) => tab.key === active);
    let next = -1;
    if (event.key === "ArrowRight") next = (at + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (at - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    choose(tab.key);
    list.current?.querySelector<HTMLButtonElement>(`#aba-${tab.key}`)?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="border-grey-100 -mx-1 flex gap-1 overflow-x-auto border-b px-1"
      >
        {tabs.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              id={`aba-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`painel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => choose(tab.key)}
              className={cn(
                "-mb-px inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 text-sm font-semibold",
                selected
                  ? "border-primary text-text-primary"
                  : "text-text-secondary-dark hover:text-text-primary border-transparent",
              )}
            >
              {tab.label}
              {tab.marks > 0 ? (
                <span
                  className="bg-warning-tint text-text-primary inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs tabular-nums"
                  title={tab.marksLabel ?? undefined}
                >
                  <span aria-hidden>{tab.marks}</span>
                  {tab.marksLabel ? <span className="sr-only">{tab.marksLabel}</span> : null}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.key}
          id={`painel-${tab.key}`}
          role="tabpanel"
          aria-labelledby={`aba-${tab.key}`}
          hidden={tab.key !== active}
          className="flex flex-col gap-6"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
