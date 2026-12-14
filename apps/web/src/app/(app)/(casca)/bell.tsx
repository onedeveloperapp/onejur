"use client";

// The header's bell (docs/PLANO.md 4.6; parity OP-036): how many things wait for the person plus the notices that rang
// since they last looked. Opening what waits drops the notices from the count at once, before the frame is read again;
// the frame keys it by the new notices, so one that rings later counts.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { fill } from "../../../infra/catalog.ts";
import { Badge } from "../../../ui/badge.tsx";

export const BELL_SEEN = "onejur:bell-seen";

interface BellProps {
  waiting: number;
  /** How many of them are past their time: the count turns red (TR-012). */
  late?: number;
  unseen: number;
  icon: ReactNode;
  /** What a reader hears: things waiting ({count}), with new notices ({new}), or nothing. */
  words: { waiting: string; unseen: string; none: string };
}

export function Bell({ waiting, late = 0, unseen, icon, words }: BellProps) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const looked = () => setSeen(true);
    window.addEventListener(BELL_SEEN, looked);
    return () => window.removeEventListener(BELL_SEEN, looked);
  }, []);
  const rang = seen ? 0 : unseen;
  const label =
    rang > 0
      ? fill(words.unseen, { count: waiting, new: rang })
      : waiting > 0
        ? fill(words.waiting, { count: waiting })
        : words.none;
  return (
    <Link
      href="/espera"
      prefetch={false}
      aria-label={label}
      className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 hover:text-text-primary relative inline-flex size-11 items-center justify-center rounded-md border"
    >
      {icon}
      <Badge count={waiting + rang} corner late={late > 0} />
    </Link>
  );
}
