"use server";

// The account of an invitation, created on the server with the invited address (parity ID-002, ID-003).
import { redirect } from "next/navigation";
import { resendFromInvitation, signUpFromInvitation } from "../../../../domains/identidade/index.ts";

export interface CreateState {
  code: string | null;
  /** The account exists and its confirmation went by e-mail. */
  sent: boolean;
}

export async function createAccount(token: string, _previous: CreateState, form: FormData): Promise<CreateState> {
  const terms = form.getAll("term").filter((value): value is string => typeof value === "string");
  const result = await signUpFromInvitation(
    token,
    String(form.get("name") ?? ""),
    String(form.get("password") ?? ""),
    terms,
  );
  if (result.code) return { code: result.code, sent: false };
  // Signed in already (the service asks no confirmation): the second factor comes next, on the server, so the page
  // that re-renders with the new session never shows in between.
  if (!result.confirm) redirect("/fator");
  return { code: null, sent: true };
}

export async function resendConfirmation(token: string): Promise<{ code: string | null }> {
  return resendFromInvitation(token);
}
