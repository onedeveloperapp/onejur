"use client";

// Nothing typed in a page's editor is lost (the rule "never lose what the person typed"): while the text differs from
// what was saved, leaving by the browser (closing the tab, reloading) asks the browser's own question, and leaving by a
// link of the page or the frame (the "Biblioteca" link, the menu) asks first, at the editor's foot, whether to keep
// writing. The browser's back button is answered by the draft the editor keeps in the tab, offered back when it opens
// again. The kit's guard (ui/unsaved.tsx) does this for a side panel; this one is for an editor on a page of its own.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "../../../../../ui/button.tsx";

export interface LeaveWords {
  said: string;
  keep: string;
  leave: string;
}

/** The internal address a click would open, when it is a plain click on a link of this site to another page. */
function leavingTo(event: MouseEvent): string | null {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return null;
  }
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return null;
  if (link.target && link.target !== "_self") return null;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function useLeaveGuard(dirty: boolean) {
  const router = useRouter();
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const href = leavingTo(event);
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      setAsking(href);
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);
  return {
    asking: dirty ? asking : null,
    keep: () => setAsking(null),
    /** Leaves for the address asked, after `forget` drops what the editor kept. */
    leave: (forget: () => void) => {
      const href = asking;
      setAsking(null);
      forget();
      if (href) router.push(href);
    },
  };
}

export function LeaveQuestion({
  words,
  onKeep,
  onLeave,
}: {
  words: LeaveWords;
  onKeep: () => void;
  onLeave: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label={words.said}
      className="bg-warning-tint flex flex-col gap-2 rounded-md px-3.5 py-3"
    >
      <p className="text-text-primary m-0 text-sm font-semibold">{words.said}</p>
      <span className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onKeep} autoFocus>
          {words.keep}
        </Button>
        <Button size="sm" variant="text" onClick={onLeave}>
          {words.leave}
        </Button>
      </span>
    </div>
  );
}
