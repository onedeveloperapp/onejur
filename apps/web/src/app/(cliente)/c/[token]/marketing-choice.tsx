"use client";

// The client's word about the firm's news (parity CA-099; the owner, M7 of the plan): refusing it is a right in plain
// sight, one press with no question asked, and taking it back is one press too. It never touches the notices of the
// client's own case, which have their own choice beside it. What came of it is said in full by the line above the
// button once the page reads it again; a failure is said here.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { marketingAction } from "./actions.ts";

export interface MarketingWords {
  stop: string;
  resume: string;
  working: string;
  failed: string;
}

const BUTTON = "inline-flex h-12 items-center justify-center rounded-lg px-5 text-base font-bold";

export function MarketingChoice({ token, off, words }: { token: string; off: boolean; words: MarketingWords }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();

  const choose = async () => {
    setBusy(true);
    setFailed(false);
    const done = await marketingAction(token, off === false).catch(() => null);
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
        className={`border-grey-200 text-text-primary self-start border ${BUTTON}`}
      >
        {busy ? words.working : off ? words.resume : words.stop}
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
