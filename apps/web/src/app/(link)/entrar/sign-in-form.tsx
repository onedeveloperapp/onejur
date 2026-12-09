"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { BrowserConfig } from "../../../infra/session.ts";

const WORDS: Record<string, string> = {
  invalid_credentials: "O e-mail ou a senha não conferem.",
  email_not_confirmed: "Confirme o seu e-mail antes de entrar.",
  failed: "Não foi possível entrar agora. Tente de novo.",
};

export function SignInForm({ config }: { config: BrowserConfig }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setProblem(null);
    const form = new FormData(event.currentTarget);
    const client = createBrowserClient(config.url, config.publishableKey);
    const { error } = await client.auth.signInWithPassword({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      setProblem(WORDS[error.code ?? ""] ?? WORDS.failed!);
      setPending(false);
      return;
    }
    router.replace("/inicio");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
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
      {problem ? (
        <p role="alert" className="text-sm text-red-700">
          {problem}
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
