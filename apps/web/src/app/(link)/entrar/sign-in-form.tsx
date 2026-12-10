"use client";

import Link from "next/link";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { signIn, type SignInState } from "./actions.ts";
import { useKeptForm } from "../../../ui/kept-form.ts";

const WORDS: Record<NonNullable<SignInState["code"]>, string> = {
  invalid_credentials: "O e-mail ou a senha não conferem.",
  email_not_confirmed: "Confirme o seu e-mail antes de entrar.",
  failed: "Não foi possível entrar agora. Tente de novo.",
  unavailable: "A entrada não está disponível neste ambiente.",
};

export function SignInForm({ next, forgot }: { next: string; forgot: string }) {
  const { state, pending, form } = useKeptForm(signIn, { code: null });
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field name="email" label="E-mail" type="email" autoComplete="email" required />
      <Field name="password" label="Senha" type="password" autoComplete="current-password" required />
      {state.code ? (
        <Notice tone="error">
          {WORDS[state.code]}
          {state.code === "invalid_credentials" ? (
            <>
              {" "}
              <Link href="/senha" className="font-semibold">
                {forgot}
              </Link>
            </>
          ) : null}
        </Notice>
      ) : null}
      <Button type="submit" aria-disabled={pending || undefined} disabled={pending}>
        {pending ? "Entrando" : "Entrar"}
      </Button>
      <Link href="/senha" className="text-sm font-semibold">
        {forgot}
      </Link>
    </form>
  );
}
