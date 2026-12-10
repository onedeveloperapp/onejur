"use client";

// Once what waits is on the screen, the bell's notices are marked as seen: the next time they are not new.
import { useEffect } from "react";
import { markBellSeen } from "./actions.ts";

export function BellSeen() {
  useEffect(() => {
    void markBellSeen();
  }, []);
  return null;
}
