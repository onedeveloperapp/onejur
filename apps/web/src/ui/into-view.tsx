"use client";

// A card a link names by its anchor ("#indicacoes", from another page) is brought into view once the page that holds
// it is on the screen, with the focus on it. A navigation inside the app scrolls to the anchor when the route commits,
// and a page streamed behind its loading boundary is not there yet then, so nothing scrolled: the person landed on the
// top of the page, under the card they had asked for. The address is decoded inside a try, so one typed wrong breaks
// nothing; the island draws nothing. Key it by what changes the card, so a new arrival on the same page is followed too.
import { useEffect } from "react";

/** The anchor the address names, or null when it names none or cannot be read. */
export function anchorOf(hash: string): string | null {
  if (hash.length < 2) return null;
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
}

export function IntoView({ id }: { id: string }) {
  useEffect(() => {
    const bring = () => {
      if (anchorOf(window.location.hash) !== id) return;
      const card = document.getElementById(id);
      if (!card) return;
      if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
      card.scrollIntoView({ block: "start" });
      card.focus({ preventScroll: true });
    };
    bring();
    window.addEventListener("hashchange", bring);
    return () => window.removeEventListener("hashchange", bring);
  }, [id]);
  return null;
}
