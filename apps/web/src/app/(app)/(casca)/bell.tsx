"use client";

// The header's bell (docs/PLANO.md 4.6; parity OP-036): how many things wait for the person plus the notices that rang
// since they last looked. Opening what waits drops the notices from the count at once, before the frame is read again;
// the frame keys it by the new notices, so one that rings later counts. Left out on the setup's own route, where every
// way out leaves a setup half done.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { fill } from "../../../infra/catalog.ts";
import { Badge } from "../../../ui/badge.tsx";
import { useSetupShown } from "../../../ui/setup-shown.tsx";

export const BELL_SEEN = "onejur:bell-seen";
const BELL_LATE = "onejur:bell-late";

interface BellProps {
  waiting: number;
  /** How many of them are past their time: the count turns red (TR-012). */
  late?: number;
  unseen: number;
  icon: ReactNode;
  /**
   * What a reader hears: things waiting ({count}), with new notices ({new}), or nothing; and the line shown a moment
   * when something new passed its time (TR-012).
   */
  words: { waiting: string; unseen: string; none: string; lateNew?: string };
}

export function Bell({ waiting, late = 0, unseen, icon, words }: BellProps) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const looked = () => setSeen(true);
    window.addEventListener(BELL_SEEN, looked);
    return () => window.removeEventListener(BELL_SEEN, looked);
  }, []);
  // Something new passed its time since the last read of this tab: said for a moment beside the bell (TR-012).
  const [lateNew, setLateNew] = useState(false);
  useEffect(() => {
    const before = Number(sessionStorage.getItem(BELL_LATE) ?? "-1");
    sessionStorage.setItem(BELL_LATE, String(late));
    if (before < 0 || late <= before) return undefined;
    const show = window.setTimeout(() => setLateNew(true), 0);
    const hide = window.setTimeout(() => setLateNew(false), 10_000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [late]);
  const { onRoute } = useSetupShown();
  if (onRoute) return null;
  const rang = seen ? 0 : unseen;
  const label =
    rang > 0
      ? fill(words.unseen, { count: waiting, new: rang })
      : waiting > 0
        ? fill(words.waiting, { count: waiting })
        : words.none;
  return (
    <span className="relative inline-flex">
      <Link
        href="/espera"
        prefetch={false}
        aria-label={label}
        className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 hover:text-text-primary relative inline-flex size-11 items-center justify-center rounded-md border"
      >
        {icon}
        <Badge count={waiting + rang} corner late={late > 0} />
      </Link>
      {lateNew && words.lateNew ? (
        <Link
          href="/espera"
          prefetch={false}
          role="status"
          className="border-grey-200 bg-background-paper text-text-primary absolute top-12 right-0 z-30 w-64 rounded-md border p-3 text-sm shadow-md"
        >
          {words.lateNew}
        </Link>
      ) : null}
    </span>
  );
}
