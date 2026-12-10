"use client";

// Inviting to the team (parity ID-017): the address, the role (only the titular invites an administrator) and the
// function. The link comes back at once, to copy, beside the e-mail the queue sends; the form clears for the next one.
import { useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { inviteAction, type InviteState } from "./actions.ts";
import { useKeptForm } from "../../../../ui/kept-form.ts";

export interface InviteWords {
  email: string;
  role: string;
  fn: string;
  choose: string;
  send: string;
  sending: string;
  done: string;
  copy: string;
  copied: string;
  errors: Record<string, string>;
  failed: string;
}

export function InviteForm({
  roles,
  functions,
  words,
}: {
  /** The roles this person may invite as; with one, it is not asked. */
  roles: { value: string; label: string }[];
  functions: { value: string; label: string }[];
  words: InviteWords;
}) {
  const { state, pending, form } = useKeptForm(
    inviteAction,
    {
      code: null,
      link: null,
      email: null,
    } satisfies InviteState,
    // Once the link came back, the form is ready for the next person.
    (done) => done.link !== null,
  );
  const [copied, setCopied] = useState<string | null>(null);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <div className="flex flex-col gap-4">
      <form {...form} className="flex flex-col gap-4">
        <Field name="email" label={words.email} type="email" required autoComplete="off" maxLength={254} />
        {roles.length > 1 ? (
          <SelectField name="role" label={words.role} options={roles} defaultValue="member" required />
        ) : (
          <input type="hidden" name="role" value={roles[0]?.value ?? "member"} />
        )}
        <SelectField name="function" label={words.fn} options={functions} placeholder={words.choose} required />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" className="self-start" disabled={pending}>
          {pending ? words.sending : words.send}
        </Button>
      </form>
      {state.link ? (
        <div className="flex flex-col gap-2">
          <Notice tone="success">{words.done.replace("{email}", state.email ?? "")}</Notice>
          <div className="flex flex-wrap items-center gap-2">
            <code className="bg-grey-50 text-text-primary min-w-0 flex-1 rounded-md px-3 py-2 font-mono text-xs break-all">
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
