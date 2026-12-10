"use server";

// The account of an invitation, created on the server with the invited address (parity ID-002, ID-003).
import { resendFromInvitation, signUpFromInvitation } from "../../../../domains/identidade/index.ts";

export interface CreateState {
  code: string | null;
  /** The account exists and its confirmation went by e-mail. */
  sent: boolean;
  /** The account exists and is already signed in: on to the second factor. */
  signedIn: boolean;
}

export async function createAccount(token: string, _previous: CreateState, form: FormData): Promise<CreateState> {
  const result = await signUpFromInvitation(token, String(form.get("name") ?? ""), String(form.get("password") ?? ""));
  if (result.code) return { code: result.code, sent: false, signedIn: false };
  return { code: null, sent: result.confirm, signedIn: !result.confirm };
}

export async function resendConfirmation(token: string): Promise<{ code: string | null }> {
  return resendFromInvitation(token);
}
