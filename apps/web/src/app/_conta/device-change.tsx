"use client";

// "Trocar o aparelho" and "Cadastrar um segundo aparelho", each in place (parity ID-007, ID-040; D4): the button starts the new device's factor and the card shows
// its code to read, its key to type and the field of its first six digits (on a phone, the key opened in the app of
// the same phone or copied: factor-key.tsx); confirming says the change where the person acted, and "Voltar" leaves
// the device of today as it is. Nothing starts before the person asks.
import { useState, useTransition } from "react";
import { Button } from "../../ui/button.tsx";
import { CodeField } from "../../ui/code-field.tsx";
import { Notice } from "../../ui/notice.tsx";
import { confirmDeviceAction, startDeviceAction } from "../actions/account.ts";
import { FactorKey, type FactorKeyWords } from "./factor-key.tsx";

export interface DeviceWords {
  change: string;
  lead: string;
  factorKey: FactorKeyWords;
  type: string;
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

export function DeviceChange({
  mode,
  account,
  words,
}: {
  mode: "swap" | "add";
  /** The person's e-mail, the name the app shows beside the code. */
  account: string;
  words: DeviceWords;
}) {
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
        if (pending) return;
        const form = event.currentTarget;
        const code = String(new FormData(form).get("code") ?? "");
        run(async () => {
          const answer = await confirmDeviceAction(mode, start.factorId, code);
          if (answer.code) {
            setError(words.errors[answer.code] ?? words.failed);
            // A wrong code is cleared for a new try, as the sign-in's is.
            form.reset();
          } else {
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
          <FactorKey qr={start.qr} secret={start.secret} account={account} words={words.factorKey} />
        </li>
        <li>
          <p>{words.type}</p>
        </li>
      </ol>
      <CodeField label={words.code} error={error} busy={pending} />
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
