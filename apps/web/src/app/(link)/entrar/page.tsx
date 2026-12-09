import { browserConfig } from "../../../infra/session.ts";
import { SignInForm } from "./sign-in-form.tsx";

// Sign in (docs/PLANO.md 4.3): the browser reaches Supabase only to sign in; the address and the publishable key come
// from the server at run time.
// Dynamic: the configuration is read at run time, so one build serves every environment.
export const dynamic = "force-dynamic";

export default function SignIn() {
  const config = browserConfig();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Entrar no Onejuri</h1>
      {config ? (
        <SignInForm config={config} />
      ) : (
        <p className="text-neutral-600">A entrada não está disponível neste ambiente.</p>
      )}
    </div>
  );
}
