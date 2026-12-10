import { browserConfig } from "../../../infra/session.ts";
import { Logo } from "../../../ui/logo.tsx";
import { SignInForm } from "./sign-in-form.tsx";

// Sign in (docs/PLANO.md 4.3), on the server: the page ships no Supabase library (measure 7).
export const dynamic = "force-dynamic";

export default function SignIn() {
  return (
    <div className="flex flex-col gap-6">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">Entrar no OneJur</h1>
      {browserConfig() ? (
        <SignInForm />
      ) : (
        <p className="text-text-secondary-dark">A entrada não está disponível neste ambiente.</p>
      )}
    </div>
  );
}
