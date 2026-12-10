"use server";

// Sign in on the server (measure 7): the browser sends the form and gets the session's cookies back, so the sign-in
// page ships no Supabase library. Answers a code the form says in words; never a message of the service. One error
// for an unknown account and a wrong password, so nobody learns which addresses have accounts (parity ID-004).
import { redirect } from "next/navigation";
import { safeNext } from "../../../domains/identidade/index.ts";
import { authClient } from "../../../infra/session.ts";

export interface SignInState {
  code: "invalid_credentials" | "email_not_confirmed" | "failed" | "unavailable" | null;
}

export async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const { error } = await client.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) {
    const code: SignInState["code"] =
      error.code === "invalid_credentials"
        ? "invalid_credentials"
        : error.code === "email_not_confirmed"
          ? "email_not_confirmed"
          : "failed";
    return { code };
  }
  // The gate of the logged area sends on to the challenge, the factor's page or the start, as the viewer stands.
  redirect(safeNext(String(form.get("next") ?? "")));
}
