"use client";

// An act's line said with the screen it speaks of: the act returns, the page is read again, and only when the new read
// arrives is the line shown and the form closed, so "Valor salvo" never stands beside the value of before for the
// second the read takes (the walk of 2026-12-16). Until then the act is busy. A read that never comes (the network
// failed) lets the line show after a while, so nothing stays busy for good.
import { useRouter } from "next/navigation";
import { useState } from "react";

const LATE_MS = 8000;

type Waiting = { done: () => void };

export function useAfterRead(read: unknown): { after: (done: () => void) => void; waiting: boolean } {
  const router = useRouter();
  const [seen, setSeen] = useState(read);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [late, setLate] = useState<Waiting | null>(null);

  // A new read is a new object from the server: the act it waited for is on the screen now.
  if (seen !== read) {
    setSeen(read);
    if (waiting) {
      waiting.done();
      setWaiting(null);
    }
  } else if (waiting && late === waiting) {
    waiting.done();
    setWaiting(null);
  }

  const after = (done: () => void) => {
    const mine: Waiting = { done };
    setWaiting(mine);
    router.refresh();
    window.setTimeout(() => setLate(mine), LATE_MS);
  };

  return { after, waiting: waiting !== null };
}
