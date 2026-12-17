"use client";

// What a side panel of the settings saved, said on the card the person opened it from (the skill: "a panel that closes
// takes the place where the person acted with it"). The panel announces what it saved before it closes; the card that
// holds the same id says it in a line for some seconds, whether it stayed mounted under the panel (the panel went
// back to wherever it was opened) or mounted after it (the panel's page, opened by its own address, went on to the
// card's page). A read of the page that follows keeps the line: it lives in this island, not in the page's data.
import { CheckCircleIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { Notice } from "../../../../ui/notice.tsx";

const KEY = "onejur:salvo";
/** How long after the save a card mounted later still says it. */
const FRESH = 15_000;
/** How long the line stays. */
const SHOWN = 10_000;

/** Called by a panel right before it closes, with the id its card listens to. */
export function announceSaved(id: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() }));
  } catch {
    // A browser that keeps nothing still hears the event below.
  }
  window.dispatchEvent(new CustomEvent<string>(KEY, { detail: id }));
}

function announcedJustNow(id: string): boolean {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { id?: unknown; at?: unknown } | null;
    return stored?.id === id && typeof stored.at === "number" && Date.now() - stored.at < FRESH;
  } catch {
    return false;
  }
}

export function SavedNote({ id, text }: { id: string; text: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        // Nothing kept, nothing to clear.
      }
      setShown(true);
      clearTimeout(hide);
      hide = setTimeout(() => setShown(false), SHOWN);
    };
    const heard = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) show();
    };
    window.addEventListener(KEY, heard);
    // Mounted after the panel's own page went on to this one: the save was announced a moment before.
    const late = announcedJustNow(id) ? setTimeout(show, 0) : undefined;
    return () => {
      window.removeEventListener(KEY, heard);
      clearTimeout(late);
      clearTimeout(hide);
    };
  }, [id]);
  if (!shown) return null;
  return (
    <Notice tone="success" icon={<CheckCircleIcon size={20} weight="fill" />}>
      {text}
    </Notice>
  );
}
