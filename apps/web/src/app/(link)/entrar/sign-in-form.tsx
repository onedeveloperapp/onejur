"use client";

import { useActionState } from "react";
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
      <label className="flex flex-col gap-1 text-sm font-medium">
        E-mail
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          className="rounded border border-neutral-300 px-3 py-2 font-normal"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Senha
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="rounded border border-neutral-300 px-3 py-2 font-normal"
        />
      </label>
      {state.code ? (
        <p role="alert" className="text-sm text-red-700">
          {WORDS[state.code]}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-neutral-900 px-4 py-2 font-medium text-white disabled:opacity-60"
      >
        {pending ? "Entrando" : "Entrar"}
      </button>
    </form>
  );
}
