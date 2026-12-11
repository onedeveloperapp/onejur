"use client";

// Once what waits is on the screen, the bell's notices are marked as seen: the next time they are not new, and the
// bell's count leaves them out at once.
import { useEffect } from "react";
import { BELL_SEEN } from "../bell.tsx";
import { markBellSeen } from "./actions.ts";

export function BellSeen() {
  useEffect(() => {
    void markBellSeen().then(() => window.dispatchEvent(new Event(BELL_SEEN)));
  }, []);
  return null;
}
