"use server";

// Sign in on the server (measure 7): the browser sends the form and gets the session's cookies back, so the sign-in
// page ships no Supabase library. Answers a code the form says in words; never a message of the service. One error
// for an unknown account and a wrong password, so nobody learns which addresses have accounts (parity ID-004). An
// address not confirmed yet gets its confirmation again from here, and too many tries say so, with when to try again.
import { redirect } from "next/navigation";
import { safeNext } from "../../../domains/identidade/index.ts";
import { authClient, requestOrigin } from "../../../infra/session.ts";

export interface SignInState {
  code: "invalid_credentials" | "email_not_confirmed" | "rate_limited" | "failed" | "unavailable" | null;
  /** The address typed, kept for "Mandar o e-mail de novo" when it is not confirmed yet. */
  email?: string;
}

export async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const email = String(form.get("email") ?? "").trim();
  const { error } = await client.auth.signInWithPassword({
    email,
    password: String(form.get("password") ?? ""),
  });
  if (error) {
    if (error.code === "invalid_credentials") return { code: "invalid_credentials" };
    if (error.code === "email_not_confirmed") return { code: "email_not_confirmed", email };
    if (error.code === "over_request_rate_limit" || error.status === 429) return { code: "rate_limited" };
    return { code: "failed" };
  }
  // The gate of the logged area sends on to the challenge, the factor's page or the start, as the viewer stands.
  redirect(safeNext(String(form.get("next") ?? "")));
}

/**
 * Sends the confirmation of an account again (parity ID-003), to the address the sign-in was refused for. The
 * service answers the same for an address with no account, and holds its own limit of sends per address.
 */
export async function resendSignInConfirmation(email: string): Promise<{ code: "rate_limited" | "failed" | null }> {
  const address = typeof email === "string" ? email.trim() : "";
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(address)) return { code: "failed" };
  const client = await authClient();
  if (!client) return { code: "failed" };
  const origin = await requestOrigin();
  const { error } = await client.auth.resend({
    type: "signup",
    email: address,
    options: { emailRedirectTo: `${origin}/entrar/retorno?next=${encodeURIComponent("/fator")}` },
  });
  if (!error) return { code: null };
  const limited =
    error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" || error.status === 429;
  return { code: limited ? "rate_limited" : "failed" };
}
