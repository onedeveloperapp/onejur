"use client";

import { useActionState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { signIn, type SignInState } from "./actions.ts";

const WORDS: Record<NonNullable<SignInState["code"]>, string> = {
  invalid_credentials: "O e-mail ou a senha não conferem.",
  email_not_confirmed: "Confirme o seu e-mail antes de entrar.",
  failed: "Não foi possível entrar agora. Tente de novo.",
  unavailable: "A entrada não está disponível neste ambiente.",
};

export function SignInForm() {
  const [state, submit, pending] = useActionState(signIn, { code: null });
  return (
    <form action={submit} className="flex flex-col gap-4">
      <Field name="email" label="E-mail" type="email" autoComplete="email" required />
      <Field name="password" label="Senha" type="password" autoComplete="current-password" required />
      {state.code ? <Notice tone="error">{WORDS[state.code]}</Notice> : null}
      <Button type="submit" aria-disabled={pending || undefined} disabled={pending}>
        {pending ? "Entrando" : "Entrar"}
      </Button>
    </form>
  );
}
