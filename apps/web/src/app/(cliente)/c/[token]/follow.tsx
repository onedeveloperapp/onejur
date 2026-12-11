"use client";

// While the firm's check of what the client sent runs, the page reads itself again now and then, for a limited time
// (docs/PLANO.md 4.4: a page by token asks by time, never with a session's live marks). Draws nothing.
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY_MS = 5_000;
const AT_MOST = 24;

export function Follow() {
  const router = useRouter();
  useEffect(() => {
    let left = AT_MOST;
    const timer = window.setInterval(() => {
      left -= 1;
      if (left <= 0) window.clearInterval(timer);
      router.refresh();
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
