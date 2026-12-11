"use client";

// The hook of what changed a moment ago (parity PL-025): given each part's state, answers whether a part changed in
// the last six seconds; the first reading marks nothing. The rule is fresh.ts.
import { useEffect, useRef, useState } from "react";
import { changedKeys, FRESH_MS, stillFresh } from "./fresh.ts";

const now = () => Date.now();

export function useFresh(states: Readonly<Record<string, string>>): (key: string) => boolean {
  const before = useRef<Readonly<Record<string, string>> | null>(null);
  const [marked, setMarked] = useState<Record<string, number>>({});
  const signature = JSON.stringify(states);
  useEffect(() => {
    const after = JSON.parse(signature) as Record<string, string>;
    const changed = before.current ? changedKeys(before.current, after) : [];
    before.current = after;
    if (changed.length === 0) return;
    const at = now();
    setMarked((current) => ({ ...stillFresh(current, at), ...Object.fromEntries(changed.map((key) => [key, at])) }));
    const timer = setTimeout(() => setMarked((current) => stillFresh(current, now())), FRESH_MS);
    return () => clearTimeout(timer);
  }, [signature]);
  return (key) => key in marked;
}
