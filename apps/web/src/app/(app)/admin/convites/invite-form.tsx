"use client";

import { useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { inviteFounderAction, type InviteState } from "./actions.ts";
import { useKeptForm } from "../../../../ui/kept-form.ts";

export interface InviteWords {
  email: string;
  firm: string;
  send: string;
  sending: string;
  done: string;
  copy: string;
  copied: string;
  errors: Record<string, string>;
  failed: string;
}

export function InviteFounderForm({ origin, words }: { origin: string; words: InviteWords }) {
  const { state, pending, form } = useKeptForm(
    inviteFounderAction.bind(null, origin),
    {
      code: null,
      link: null,
    } satisfies InviteState,
    // Once the link came back, the form is ready for the next firm.
    (done) => done.link !== null,
  );
  const [copied, setCopied] = useState<string | null>(null);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <div className="flex flex-col gap-4">
      <form {...form} className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <Field name="email" label={words.email} type="email" required autoComplete="off" />
        <Field name="firm" label={words.firm} required minLength={2} maxLength={120} autoComplete="off" />
        <Button type="submit" disabled={pending}>
          {pending ? words.sending : words.send}
        </Button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {state.link ? (
        <div className="flex flex-col gap-2">
          <Notice tone="success">{words.done}</Notice>
          <div className="flex flex-wrap items-center gap-2">
            <code className="bg-grey-50 text-text-primary min-w-0 flex-1 rounded-md px-3 py-2 font-mono text-xs break-words">
              {state.link}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(state.link ?? "").then(() => setCopied(state.link));
              }}
            >
              {copied === state.link ? words.copied : words.copy}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
