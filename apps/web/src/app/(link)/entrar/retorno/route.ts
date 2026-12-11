// The return of an e-mail's link (parity ID-005): the code of this browser's sign-up, or a token's hash, becomes the
// session; then to where the link said (only a path of this app), to the new password after a recovery. A link that
// did not open a session sends to sign in with a line that says so, never to a dead end. No tracker.
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { openLink, safeNext } from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  // The first of the two links of a change of address (parity ID-039) opens no session: the service answers with
  // neither a code nor an error, and the page the person goes back to says what is still missing.
  if (!["code", "token_hash", "error", "error_code"].some((key) => params.has(key)) && (await currentClaims())) {
    redirect(safeNext(params.get("next")));
  }
  const { code, recovery } = await openLink({
    code: params.get("code"),
    tokenHash: params.get("token_hash"),
    type: params.get("type"),
  });
  if (code) redirect("/entrar?aviso=link");
  redirect(recovery ? "/senha/nova" : safeNext(params.get("next")));
}
