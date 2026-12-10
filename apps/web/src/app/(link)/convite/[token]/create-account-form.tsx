"use client";

// Creating the account of an invitation (parity ID-002, ID-003): the name and a password, the address never typed.
// Once the confirmation went, the form becomes the wait for it, with a resend after 60 seconds.
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { createAccount, resendConfirmation, type CreateState } from "./actions.ts";

export interface CreateWords {
  name: string;
  password: string;
  passwordHint: string;
  create: string;
  creating: string;
  terms: string;
  sentTitle: string;
  sentLine: string;
  resend: string;
  resendWait: string;
  resent: string;
  errors: Record<string, string>;
  failed: string;
}

const WAIT = 60;

export function CreateAccountForm({ token, words }: { token: string; words: CreateWords }) {
  const router = useRouter();
  const [state, submit, pending] = useActionState(createAccount.bind(null, token), {
    code: null,
    sent: false,
    signedIn: false,
  } satisfies CreateState);
  const [left, setLeft] = useState(WAIT);
  const [resent, setResent] = useState<string | null>(null);
  const [resending, startResend] = useTransition();

  useEffect(() => {
    if (state.signedIn) router.replace("/fator");
  }, [state.signedIn, router]);

  useEffect(() => {
    if (!state.sent || left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [state.sent, left]);

  if (state.sent) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-text-primary-dark text-lg font-bold">{words.sentTitle}</h2>
        <p className="text-text-secondary-dark">{words.sentLine}</p>
        {resent ? <Notice tone={resent === words.resent ? "success" : "error"}>{resent}</Notice> : null}
        <Button
          variant="outline"
          className="self-start"
          disabled={left > 0 || resending}
          onClick={() =>
            startResend(async () => {
              const { code } = await resendConfirmation(token);
              setResent(code ? (words.errors[code] ?? words.failed) : words.resent);
              setLeft(WAIT);
            })
          }
        >
          {left > 0 ? words.resendWait.replace("{seconds}", String(left)) : words.resend}
        </Button>
      </div>
    );
  }

  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form action={submit} className="flex flex-col gap-4">
      <Field name="name" label={words.name} autoComplete="name" required minLength={3} maxLength={120} />
      <Field
        name="password"
        label={words.password}
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint={words.passwordHint}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className="text-text-muted text-xs">{words.terms}</p>
      <Button type="submit" disabled={pending}>
        {pending ? words.creating : words.create}
      </Button>
    </form>
  );
}
