"use client";

// "Trocar o aparelho" and "Cadastrar um segundo aparelho", each in place (parity ID-007, ID-040; D4): the button starts the new device's factor and the card shows
// its code to read, its key to type and the field of its first six digits; confirming says the change where the
// person acted, and "Voltar" leaves the device of today as it is. Nothing starts before the person asks.
import { useState, useTransition } from "react";
import { Button } from "../../ui/button.tsx";
import { CodeField } from "../../ui/code-field.tsx";
import { Notice } from "../../ui/notice.tsx";
import { confirmDeviceAction, startDeviceAction } from "../actions/account.ts";

export interface DeviceWords {
  change: string;
  lead: string;
  scan: string;
  key: string;
  type: string;
  qrAlt: string;
  code: string;
  confirm: string;
  confirming: string;
  starting: string;
  back: string;
  changed: string;
  startFailed: string;
  failed: string;
  errors: Record<string, string>;
}

type Start = { factorId: string; qr: string; secret: string };

export function DeviceChange({ mode, words }: { mode: "swap" | "add"; words: DeviceWords }) {
  const [start, setStart] = useState<Start | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, run] = useTransition();

  if (!start) {
    return (
      <div className="flex flex-col gap-3">
        {done ? <Notice tone="success">{words.changed}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          variant="outline"
          className="self-start"
          disabled={pending}
          onClick={() =>
            run(async () => {
              setDone(false);
              const answer = await startDeviceAction(mode);
              if (answer.start) {
                setError(null);
                setStart(answer.start);
              } else setError(words.errors[answer.code ?? ""] ?? words.startFailed);
            })
          }
        >
          {pending ? words.starting : words.change}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="border-grey-100 flex flex-col gap-4 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const code = String(new FormData(event.currentTarget).get("code") ?? "");
        run(async () => {
          const answer = await confirmDeviceAction(mode, start.factorId, code);
          if (answer.code) setError(words.errors[answer.code] ?? words.failed);
          else {
            setError(null);
            setStart(null);
            setDone(true);
          }
        });
      }}
    >
      <p className="text-text-secondary-dark text-sm">{words.lead}</p>
      <ol className="text-text-primary flex list-decimal flex-col gap-4 pl-5">
        <li>
          <p>{words.scan}</p>
          {/* The service draws the code as an SVG in a data address: an image of the page, never a request. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={start.qr}
            alt={words.qrAlt}
            width={176}
            height={176}
            className="bg-background-paper mt-3 rounded-md"
          />
          <p className="text-text-muted mt-3 text-sm">{words.key}</p>
          <code className="bg-grey-50 text-text-primary mt-1 block rounded-md px-3 py-2 font-mono text-sm break-all">
            {start.secret}
          </code>
        </li>
        <li>
          <p>{words.type}</p>
        </li>
      </ol>
      <CodeField label={words.code} error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? words.confirming : words.confirm}
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            setStart(null);
            setError(null);
          }}
        >
          {words.back}
        </Button>
      </div>
    </form>
  );
}
