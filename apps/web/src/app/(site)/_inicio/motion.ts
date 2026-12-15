// The one shared watch of the home's motion (parity SP-016), for its islands only: a block reaching the screen is
// reported by a single IntersectionObserver for the whole page, from the layout pass the page runs anyway, so no island
// reads layout of its own. The trigger line is 85% of the screen's height.

/** True when the visitor asked the system for less motion: everything stays still and whole. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Where an element is the first time the observer reports it. */
export type EntryPosition = "visible" | "below" | "above";

interface Watch {
  placed: boolean;
  onPlaced: (position: EntryPosition) => void;
  onEnter: () => void;
}

const watched = new Map<Element, Watch>();
let observer: IntersectionObserver | undefined;

function unwatch(element: Element) {
  observer?.unobserve(element);
  watched.delete(element);
}

function onEntries(entries: IntersectionObserverEntry[]) {
  const viewport = window.innerHeight;
  for (const entry of entries) {
    const watch = watched.get(entry.target);
    if (!watch) continue;
    if (!watch.placed) {
      watch.placed = true;
      const { top, bottom, width, height } = entry.boundingClientRect;
      const onScreen = entry.isIntersecting || (top < viewport && bottom > 0);
      // A box with no size (hidden at this width) is never "below".
      const position: EntryPosition = onScreen ? "visible" : top >= viewport && width + height > 0 ? "below" : "above";
      watch.onPlaced(position);
      if (position !== "below") unwatch(entry.target);
      continue;
    }
    if (entry.isIntersecting) {
      watch.onEnter();
      unwatch(entry.target);
    }
  }
}

/**
 * Once: `onPlaced` with where the element is when first reported (something already on screen, or above it, is left as
 * it is: hiding it now would make what the visitor reads blink), and `onEnter` when an element that started below
 * reaches the line. Returns the function that stops watching.
 */
export function watchEntry(
  element: Element,
  callbacks: { onPlaced: (position: EntryPosition) => void; onEnter: () => void },
): () => void {
  observer ??= new IntersectionObserver(onEntries, { rootMargin: "0px 0px -15% 0px", threshold: 0 });
  watched.set(element, { placed: false, ...callbacks });
  observer.observe(element);
  return () => unwatch(element);
}
