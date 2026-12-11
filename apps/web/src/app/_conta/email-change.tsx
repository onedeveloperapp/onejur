"use client";

// "Trocar o e-mail" in place (parity ID-039): the new address, then the links the service sends to both; until both
// are opened, the person signs in with the one of today, and the card says so.
import { useState, useTransition } from "react";
import { Button } from "../../ui/button.tsx";
import { Field } from "../../ui/field.tsx";
import { fillTemplate } from "../../ui/fill-template.ts";
import { Notice } from "../../ui/notice.tsx";
import { askEmailAction } from "../actions/account.ts";

export interface EmailWords {
  change: string;
  field: string;
  send: string;
  sending: string;
  back: string;
  sent: string;
  failed: string;
  errors: Record<string, string>;
}

export function EmailChange({ back, words }: { back: string; words: EmailWords }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <div className="flex flex-col items-start gap-2">
        {sent ? <Notice tone="success">{fillTemplate(words.sent, { email: sent })}</Notice> : null}
        <Button
          variant="text"
          size="sm"
          className="-ml-2"
          onClick={() => {
            setSent(null);
            setOpen(true);
          }}
        >
          {words.change}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="mt-2 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
        start(async () => {
          const { code } = await askEmailAction(back, email);
          if (code) {
            setError(words.errors[code] ?? words.failed);
            return;
          }
          setError(null);
          setSent(email);
          setOpen(false);
        });
      }}
    >
      <Field name="email" type="email" label={words.field} autoComplete="email" required error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? words.sending : words.send}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => {
            setError(null);
            setOpen(false);
          }}
        >
          {words.back}
        </Button>
      </div>
    </form>
  );
}
