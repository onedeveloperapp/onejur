"use client";

// While something the client is waiting for moves on its own (the firm's check of what they sent, a signature at the
// provider, the account being put in order), the page reads itself again every ten seconds for five minutes, only
// while the tab is in view, and at once when the client comes back to it, as after signing at the provider's page
// (docs/PLANO.md 4.4: a page by token asks by time, never with a session's live marks). Draws nothing.
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY_MS = 10_000;
const FOR_MS = 5 * 60_000;

export function Follow() {
  const router = useRouter();
  useEffect(() => {
    const until = Date.now() + FOR_MS;
    const read = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(() => {
      if (Date.now() > until) window.clearInterval(timer);
      else read();
    }, EVERY_MS);
    // Coming back to the tab reads at once, past the five minutes too: the client may have gone to sign.
    const back = () => read();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [router]);
  return null;
}
