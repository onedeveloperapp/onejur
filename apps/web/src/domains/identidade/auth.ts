// What the door asks of the sign-in service (parity ID-002, ID-003, ID-006, ID-007, ID-008, ID-012), on the server,
// over the request's cookies: the pages of the light layout ship no Supabase library but the sign-in's. Each answers
// a code the screen says in words, never a message of the service.
import { authClient, currentClaims, requestOrigin } from "../../infra/session.ts";
import { readInvitation, readViewer } from "./queries.ts";
import { nameOk, passwordMissing, safeNext } from "./rules.ts";

/** The issuer the authenticator app shows beside the code (docs/PLANO.md 2). */
const ISSUER = "OneJur";

type Code = string | null;

function serviceCode(error: { code?: string; status?: number } | null): Code {
  if (!error) return null;
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "already_registered";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "rate_limited";
    case "email_address_not_authorized":
    case "email_address_invalid":
      return "email_unavailable";
    case "weak_password":
      return "password_weak";
    case "mfa_verification_failed":
    case "mfa_challenge_expired":
      return "wrong_code";
    case "insufficient_aal":
      return "factor_due";
    default:
      return "failed";
  }
}

/**
 * Whether this request is a support visit (parity OP-017). The sign-in service acts on the session's own account, and
 * in a visit that is the operator's: a password or a factor changed there would be the operator's, never the person
 * visited, so nothing of the service runs in a visit.
 */
async function inVisit(): Promise<boolean> {
  const claims = await currentClaims();
  if (!claims) return false;
  const viewer = await readViewer(claims).catch(() => null);
  return Boolean(viewer?.visit);
}

/**
 * Creates the account of an invitation (parity ID-002; D5): the address is the invitation's, read on the server, never
 * typed; the confirmation goes by link to it. confirm says whether the person must open that link (the service asks
 * it) or is already signed in (a project that does not ask it).
 */
export async function signUpFromInvitation(
  token: string,
  name: string,
  password: string,
  terms: readonly string[],
): Promise<{ code: Code; confirm: boolean }> {
  if (!nameOk(name)) return { code: "name_short", confirm: false };
  if (passwordMissing(password).length > 0) return { code: "password_weak", confirm: false };
  const invitation = await readInvitation(token);
  if (!invitation || invitation.state !== "open") return { code: "invitation_closed", confirm: false };
  const client = await authClient();
  if (!client) return { code: "unavailable", confirm: false };
  const origin = await requestOrigin();
  const { data, error } = await client.auth.signUp({
    email: invitation.email,
    password,
    options: {
      // The legal texts the page showed, accepted by creating the account (parity ID-A01): the database records the
      // ones in force among them.
      data: { display_name: name.trim(), ...(terms.length > 0 ? { accepted_terms: terms.slice(0, 10) } : {}) },
      emailRedirectTo: `${origin}/entrar/retorno?next=${encodeURIComponent("/fator")}`,
    },
  });
  if (error) return { code: serviceCode(error), confirm: false };
  // An address that already has an account comes back with no identity, so nobody learns it exists from the answer.
  if (data.user && (data.user.identities?.length ?? 0) === 0) return { code: "already_registered", confirm: false };
  return { code: null, confirm: !data.session };
}

/** Sends the confirmation of an invitation's account again (parity ID-003): from the server, to the invited address. */
export async function resendFromInvitation(token: string): Promise<{ code: Code }> {
  const invitation = await readInvitation(token);
  if (!invitation || invitation.state !== "open") return { code: "invitation_closed" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const origin = await requestOrigin();
  const { error } = await client.auth.resend({
    type: "signup",
    email: invitation.email,
    options: { emailRedirectTo: `${origin}/entrar/retorno?next=${encodeURIComponent("/fator")}` },
  });
  return { code: serviceCode(error) };
}

/** Opens the session a link of an e-mail carries: a code (this browser's sign-up) or a token's hash. */
export async function openLink(params: {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
}): Promise<{ code: Code; recovery: boolean }> {
  const client = await authClient();
  if (!client) return { code: "unavailable", recovery: false };
  if (params.code) {
    const { error } = await client.auth.exchangeCodeForSession(params.code);
    return { code: serviceCode(error), recovery: false };
  }
  const types = ["signup", "email", "recovery", "invite", "email_change"] as const;
  const type = types.find((known) => known === params.type);
  if (params.tokenHash && type) {
    const { error } = await client.auth.verifyOtp({ type, token_hash: params.tokenHash });
    return { code: serviceCode(error), recovery: type === "recovery" };
  }
  return { code: "failed", recovery: false };
}

export interface FactorStart {
  factorId: string;
  /** The QR code as the service draws it: an SVG in a data address. */
  qr: string;
  secret: string;
}

/**
 * Starts the second factor (parity ID-007; D3): an authenticator app only. A factor started and never confirmed is
 * removed first, so a new start never meets an old one.
 */
export async function startFactor(): Promise<{ code: Code; start: FactorStart | null }> {
  if (await inVisit()) return { code: "in_visit", start: null };
  const client = await authClient();
  if (!client) return { code: "unavailable", start: null };
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) return { code: serviceCode(listed.error), start: null };
  for (const factor of listed.data.all) {
    if (factor.status !== "verified") await client.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    issuer: ISSUER,
    friendlyName: `${ISSUER} ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) return { code: serviceCode(error) ?? "failed", start: null };
  return { code: null, start: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

/** Confirms a factor just started with its first code; the session is raised to aal2. */
export async function confirmFactor(factorId: string, code: string): Promise<{ code: Code }> {
  if (!/^\d{6}$/u.test(code)) return { code: "wrong_code" };
  if (await inVisit()) return { code: "in_visit" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
  return { code: serviceCode(error) };
}

/** A device whose authenticator app opens the account. */
export interface Device {
  id: string;
  since: Date;
}

/** How many devices open an account (D4): losing one leaves the other. */
const DEVICES = 2;

/** The person's devices (parity ID-007, ID-040; D4), the oldest first; none when the service cannot say. */
export async function myDevices(): Promise<{ code: Code; devices: Device[] }> {
  if (await inVisit()) return { code: "in_visit", devices: [] };
  const client = await authClient();
  if (!client) return { code: "unavailable", devices: [] };
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) return { code: serviceCode(listed.error), devices: [] };
  const devices = listed.data.totp
    .filter((f) => f.status === "verified")
    .map((f) => ({ id: f.id, since: new Date(f.created_at) }))
    .sort((a, b) => a.since.getTime() - b.since.getTime());
  return { code: null, devices };
}

/** A new device in place of the one of today, or beside it (D4). */
export type DeviceMode = "swap" | "add";

/**
 * Starts the factor of a new device (parity ID-007, ID-040): the person's factor of today keeps working until the new
 * one is confirmed, so the account is never without one (D3). A start never confirmed is removed first; the name is
 * unique to the minute, as the service asks of two factors of one person.
 */
export async function startNewDevice(mode: DeviceMode): Promise<{ code: Code; start: FactorStart | null }> {
  if (await inVisit()) return { code: "in_visit", start: null };
  const client = await authClient();
  if (!client) return { code: "unavailable", start: null };
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) return { code: serviceCode(listed.error), start: null };
  if (mode === "add" && listed.data.totp.filter((f) => f.status === "verified").length >= DEVICES) {
    return { code: "devices_full", start: null };
  }
  for (const factor of listed.data.all) {
    if (factor.status !== "verified") await client.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    issuer: ISSUER,
    friendlyName: `${ISSUER} ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
  });
  if (error || !data) return { code: serviceCode(error) ?? "failed", start: null };
  return { code: null, start: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

/**
 * Confirms the new device with its first code. In place of the one of today, every other factor of the person is then
 * removed: from then on only the new device's codes open the account. Beside it, both do (D4).
 */
export async function confirmNewDevice(factorId: string, code: string, mode: DeviceMode): Promise<{ code: Code }> {
  if (!/^\d{6}$/u.test(code)) return { code: "wrong_code" };
  if (await inVisit()) return { code: "in_visit" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
  if (error || mode === "add") return { code: serviceCode(error) };
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) return { code: serviceCode(listed.error) };
  for (const factor of listed.data.all) {
    if (factor.id === factorId) continue;
    const gone = await client.auth.mfa.unenroll({ factorId: factor.id });
    if (gone.error) return { code: "old_device_kept" };
  }
  return { code: null };
}

/** Takes one of the person's devices away (parity ID-007; D4), never the last: the account is never without one. */
export async function removeDevice(factorId: string): Promise<{ code: Code }> {
  if (await inVisit()) return { code: "in_visit" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) return { code: serviceCode(listed.error) };
  const verified = listed.data.totp.filter((f) => f.status === "verified");
  if (!verified.some((f) => f.id === factorId)) return { code: null };
  if (verified.length < 2) return { code: "last_device" };
  const { error } = await client.auth.mfa.unenroll({ factorId });
  return { code: serviceCode(error) };
}

/**
 * The challenge at sign in (parity ID-008): the code of any of the person's devices raises the session to aal2. The
 * person does not say which device they hold, so each is tried.
 */
export async function answerChallenge(code: string): Promise<{ code: Code }> {
  if (!/^\d{6}$/u.test(code)) return { code: "wrong_code" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const listed = await client.auth.mfa.listFactors();
  if (listed.error) return { code: serviceCode(listed.error) };
  let answer: Code = "factor_missing";
  for (const factor of listed.data.totp.filter((f) => f.status === "verified")) {
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    answer = serviceCode(error);
    if (answer !== "wrong_code") break;
  }
  return { code: answer };
}

/**
 * Sends the link to a new password (parity ID-006). The answer is the same whether the address has an account or not,
 * so nobody learns it from the screen.
 */
export async function sendPasswordLink(email: string): Promise<{ code: Code }> {
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const origin = await requestOrigin();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${origin}/entrar/retorno?next=${encodeURIComponent("/senha/nova")}`,
  });
  const code = serviceCode(error);
  return { code: code === "rate_limited" ? code : null };
}

/** Saves a new password for the signed-in person, under the same rules as the sign-up. */
export async function setNewPassword(password: string): Promise<{ code: Code }> {
  if (passwordMissing(password).length > 0) return { code: "password_weak" };
  if (await inVisit()) return { code: "in_visit" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const { error } = await client.auth.updateUser({ password });
  return { code: serviceCode(error) };
}

/**
 * Asks to sign in with another address (parity ID-039): the service sends a link to it and one to the address of today,
 * and the account keeps the address of today until both are opened. `back` is where the links return to.
 */
export async function askNewEmail(email: string, back: string): Promise<{ code: Code }> {
  const wanted = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(wanted) || wanted.length > 254) return { code: "email_invalid" };
  if (await inVisit()) return { code: "in_visit" };
  const client = await authClient();
  if (!client) return { code: "unavailable" };
  const claims = await currentClaims();
  if (claims?.email === wanted) return { code: "email_same" };
  const origin = await requestOrigin();
  const { error } = await client.auth.updateUser(
    { email: wanted },
    { emailRedirectTo: `${origin}/entrar/retorno?next=${encodeURIComponent(safeNext(back, "/settings"))}` },
  );
  const code = serviceCode(error);
  return { code: code === "already_registered" ? "email_taken" : code };
}

/** Signs out on this device only (parity ID-012). */
export async function signOut(): Promise<void> {
  const client = await authClient();
  await client?.auth.signOut({ scope: "local" });
}
