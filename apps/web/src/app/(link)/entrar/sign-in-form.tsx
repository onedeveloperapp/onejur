"use client";

// The sign-in form (parity ID-004): each refusal said for what it is, with what the person can do. An address not
// confirmed yet offers its confirmation again in place, then waits the minute the service asks between two sends;
// too many tries say to wait a few minutes, never "try again" at once.
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { Notice } from "../../../ui/notice.tsx";
import { resendSignInConfirmation, signIn, type SignInState } from "./actions.ts";
import { useKeptForm } from "../../../ui/kept-form.ts";

export interface SignInWords {
  email: string;
  password: string;
  enter: string;
  entering: string;
  forgot: string;
  errors: Record<NonNullable<SignInState["code"]>, string>;
  /** "O link de confirmação foi para {email}." */
  notConfirmedTo: string;
  resend: string;
  /** "Mandar de novo em {seconds} s". */
  resendWait: string;
  resending: string;
  /** "Mandamos de novo para {email}. Abra o link do e-mail para confirmar." */
  resent: string;
  resendLimited: string;
  resendFailed: string;
}

/** The minute the service asks between two sends of the same confirmation. */
const WAIT = 60;

function Resend({ email, words }: { email: string; words: SignInWords }) {
  const [left, setLeft] = useState(0);
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <div className="flex flex-col gap-2">
      {said ? <Notice tone={said.ok ? "success" : "error"}>{said.text}</Notice> : null}
      <Button
        variant="outline"
        className="self-start"
        disabled={pending || left > 0}
        onClick={() =>
          start(async () => {
            const { code } = await resendSignInConfirmation(email).catch(() => ({ code: "failed" as const }));
            setSaid(
              code === null
                ? { text: fillTemplate(words.resent, { email }), ok: true }
                : { text: code === "rate_limited" ? words.resendLimited : words.resendFailed, ok: false },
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

export function SignInForm({ next, words }: { next: string; words: SignInWords }) {
  const { state, pending, form } = useKeptForm(signIn, { code: null });
  const unconfirmed = state.code === "email_not_confirmed" && state.email ? state.email : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field name="email" label={words.email} type="email" autoComplete="email" required />
      <Field name="password" label={words.password} type="password" autoComplete="current-password" required />
      {state.code ? (
        <Notice tone={unconfirmed ? "warning" : "error"}>
          {words.errors[state.code]}
          {unconfirmed ? <> {fillTemplate(words.notConfirmedTo, { email: unconfirmed })}</> : null}
          {state.code === "invalid_credentials" ? (
            <>
              {" "}
              <Link href="/senha" className="font-semibold">
                {words.forgot}
              </Link>
            </>
          ) : null}
        </Notice>
      ) : null}
      {unconfirmed ? <Resend key={unconfirmed} email={unconfirmed} words={words} /> : null}
      <Button type="submit" aria-disabled={pending || undefined} disabled={pending}>
        {pending ? words.entering : words.enter}
      </Button>
      <Link href="/senha" className="text-sm font-semibold">
        {words.forgot}
      </Link>
    </form>
  );
}
