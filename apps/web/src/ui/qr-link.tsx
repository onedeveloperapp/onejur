"use client";

// The QR of WhatsApp Web while a linking is open (the user, 2026-12-15): the code the worker writes as OpenWA gives it,
// read with the phone of the number (the firm's on Conexões, OneJur's own on the operator's console), and what to tap; the page reads itself again every few seconds while the linking
// is open, since WhatsApp changes the code often, and stops on its own after the linking's time. "Parar" ends it.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "./button.tsx";

const EVERY_MS = 4_000;
const AT_MOST = 100;

export interface QrLinkWords {
  preparing: string;
  steps: string;
  alt: string;
  changes: string;
  stop: string;
  failed: string;
}

export function QrLinkPanel({
  qr,
  words,
  stop,
}: {
  qr: string | null;
  words: QrLinkWords;
  stop: () => Promise<{ code: string | null }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  useEffect(() => {
    let left = AT_MOST;
    const timer = window.setInterval(() => {
      left -= 1;
      if (left <= 0) window.clearInterval(timer);
      router.refresh();
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [router]);
  return (
    <div className="flex flex-wrap items-start gap-4" aria-live="polite">
      {qr ? (
        // A data address the worker wrote: Next's image optimizer has nothing to do with it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qr}
          alt={words.alt}
          width={232}
          height={232}
          className="border-grey-100 rounded-lg border bg-white p-2"
        />
      ) : (
        <div
          className="border-grey-100 bg-grey-25 flex h-[232px] w-[232px] items-center justify-center rounded-lg border p-4 text-center"
          role="status"
        >
          <span className="text-text-secondary-dark text-sm">{words.preparing}</span>
        </div>
      )}
      <div className="flex max-w-md min-w-[14rem] flex-1 flex-col gap-2">
        <p className="text-text-primary m-0 text-sm">{words.steps}</p>
        {qr ? <p className="text-text-muted m-0 text-sm">{words.changes}</p> : null}
        <div>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const { code } = await stop();
                setError(code !== null);
                if (code === null) router.refresh();
              })
            }
          >
            {words.stop}
          </Button>
        </div>
        {error ? (
          <p className="text-error m-0 text-sm" role="alert">
            {words.failed}
          </p>
        ) : null}
      </div>
    </div>
  );
}
