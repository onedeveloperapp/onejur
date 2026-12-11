"use client";

import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { newPasswordAction, sendLinkAction } from "./actions.ts";
import { useKeptForm } from "../../../ui/kept-form.ts";

interface Words {
  errors: Record<string, string>;
  failed: string;
}

export function SendLinkForm({
  words,
}: {
  words: Words & { email: string; send: string; sending: string; sent: string };
}) {
  const { state, pending, form } = useKeptForm(sendLinkAction, { code: null, sent: false });
  if (state.sent) return <Notice tone="success">{words.sent}</Notice>;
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
  words: Words & { password: string; hint: string; save: string; saving: string };
}) {
  const { state, pending, form } = useKeptForm(newPasswordAction, { code: null });
  const error = state?.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      {from ? <input type="hidden" name="de" value={from} /> : null}
      <Field
        name="password"
        label={words.password}
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint={words.hint}
        error={error}
      />
      <Button type="submit" disabled={pending}>
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
