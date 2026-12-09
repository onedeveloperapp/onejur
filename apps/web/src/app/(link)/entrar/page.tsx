import { browserConfig } from "../../../infra/session.ts";
import { SignInForm } from "./sign-in-form.tsx";

// Sign in (docs/PLANO.md 4.3), on the server: the page ships no Supabase library (measure 7).
export const dynamic = "force-dynamic";

export default function SignIn() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Entrar no Onejuri</h1>
      {browserConfig() ? (
        <SignInForm />
      ) : (
        <p className="text-neutral-600">A entrada não está disponível neste ambiente.</p>
      )}
    </div>
  );
}
