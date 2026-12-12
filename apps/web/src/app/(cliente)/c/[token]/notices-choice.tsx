"use client";

// The client's choice of the process notices on WhatsApp (parity AT-058; the owner, 2026-11-03): stopped here as SAIR
// stops them, and taken back here too. The outcome is said beside the button.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { noticesAction } from "./actions.ts";

export interface NoticesWords {
  stop: string;
  resume: string;
  working: string;
  failed: string;
}

export function NoticesChoice({ token, stopped, words }: { token: string; stopped: boolean; words: NoticesWords }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();

  const choose = async () => {
    setBusy(true);
    setFailed(false);
    const done = await noticesAction(token, stopped === false).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setFailed(true);
    start(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => void choose()}
        disabled={busy}
        className="border-grey-200 text-text-primary inline-flex h-12 items-center justify-center self-start rounded-lg border px-5 text-base font-bold"
      >
        {busy ? words.working : stopped ? words.resume : words.stop}
      </button>
      {failed ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {words.failed}
        </p>
      ) : null}
    </div>
  );
}
