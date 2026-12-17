"use client";

// The link to a new password and the new password (parity ID-006). Once the link was asked, the form keeps saying
// so with the address it went to, and sends it again after the minute the service asks between two sends.
import { useEffect, useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { Notice } from "../../../ui/notice.tsx";
import { NewPasswordField, type NewPasswordWords } from "../../../domains/identidade/client.ts";
import { newPasswordAction, sendLinkAction, type SendLinkState } from "./actions.ts";
import { useKeptForm } from "../../../ui/kept-form.ts";

interface Words {
  errors: Record<string, string>;
  failed: string;
}

/** The minute the service asks between two sends to the same address. */
const WAIT = 60;

function SentLink({
  email,
  words,
}: {
  email: string;
  words: Words & { sent: string; resend: string; resendWait: string; resending: string; resent: string };
}) {
  const [left, setLeft] = useState(WAIT);
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <div className="flex flex-col gap-3">
      <Notice tone="success">{fillTemplate(words.sent, { email })}</Notice>
      {said ? <Notice tone={said.ok ? "success" : "error"}>{said.text}</Notice> : null}
      <Button
        variant="outline"
        className="self-start"
        disabled={pending || left > 0}
        onClick={() =>
          start(async () => {
            const form = new FormData();
            form.set("email", email);
            const answer = await sendLinkAction({ code: null, sent: false }, form).catch((): SendLinkState => ({
              code: "failed",
              sent: false,
            }));
            setSaid(
              answer.code
                ? { text: words.errors[answer.code] ?? words.failed, ok: false }
                : { text: fillTemplate(words.resent, { email }), ok: true },
            );
            setLeft(WAIT);
          })
        }
      >
        {pending
          ? words.resending
          : left > 0
            ? fillTemplate(words.resendWait, { seconds: String(left) })
            : words.resend}
      </Button>
    </div>
  );
}

export function SendLinkForm({
  words,
}: {
  words: Words & {
    email: string;
    send: string;
    sending: string;
    /** "Se houver uma conta com {email}, ..." */
    sent: string;
    resend: string;
    resendWait: string;
    resending: string;
    resent: string;
  };
}) {
  const { state, pending, form } = useKeptForm(sendLinkAction, { code: null, sent: false });
  if (state.sent && state.email) return <SentLink email={state.email} words={words} />;
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      <Field name="email" label={words.email} type="email" autoComplete="email" required />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending}>
        {pending ? words.sending : words.send}
      </Button>
    </form>
  );
}

export function NewPasswordForm({
  from,
  words,
}: {
  /** Where the person came from, and goes back to: Perfil, or the console's "Sua conta". */
  from?: "perfil" | "conta";
  words: Words & { password: NewPasswordWords; save: string; saving: string };
}) {
  const { state, pending, form } = useKeptForm(newPasswordAction, { code: null });
  const error = state?.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      {from ? <input type="hidden" name="de" value={from} /> : null}
      <NewPasswordField words={words.password} error={error} />
      <Button type="submit" disabled={pending}>
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
