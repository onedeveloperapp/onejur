"use client";

// The client's choice of the process notices on WhatsApp (parity AT-058; the owner, 2026-11-03): stopped here as SAIR
// stops them, and taken back here too. Stopping first says what the client loses and asks again; taking them back is
// one press. The outcome is said beside the button.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { noticesAction } from "./actions.ts";

export interface NoticesWords {
  stop: string;
  resume: string;
  working: string;
  failed: string;
  /** What the client loses by stopping them. */
  stopSaid: string;
  stopConfirm: string;
  keep: string;
}

const BUTTON = "inline-flex h-12 items-center justify-center rounded-lg px-5 text-base font-bold";

export function NoticesChoice({ token, stopped, words }: { token: string; stopped: boolean; words: NoticesWords }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();

  const choose = async () => {
    setBusy(true);
    setFailed(false);
    const done = await noticesAction(token, stopped === false).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setFailed(true);
    setAsking(false);
    start(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-2">
      {asking ? (
        <div
          role="alertdialog"
          aria-labelledby="avisos-parar"
          className="bg-warning-tint flex flex-col gap-3 rounded-lg p-3"
        >
          <p id="avisos-parar" className="text-text-primary m-0 text-base">
            {words.stopSaid}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setAsking(false)}
              disabled={busy}
              className={`border-grey-200 text-text-primary border ${BUTTON}`}
            >
              {words.keep}
            </button>
            <button
              type="button"
              onClick={() => void choose()}
              disabled={busy}
              className={`text-text-primary ${BUTTON}`}
            >
              {busy ? words.working : words.stopConfirm}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => (stopped ? void choose() : setAsking(true))}
          disabled={busy}
          className={`border-grey-200 text-text-primary self-start border ${BUTTON}`}
        >
          {busy ? words.working : stopped ? words.resume : words.stop}
        </button>
      )}
      {failed ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {words.failed}
        </p>
      ) : null}
    </div>
  );
}
