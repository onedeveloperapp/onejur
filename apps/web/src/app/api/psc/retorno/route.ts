// The return from a lawyer's PSC (parity TB-074; custody 1): the PSC sends the lawyer back here with the code and the
// state; the authorization is finished in their own session, and they land on /protocolo, which says what came of it.
// Nothing of the code nor the token is logged or kept here.
import { NextResponse } from "next/server";
import { finishCloudSignature } from "../../../../domains/tribunais/index.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const denied = url.searchParams.get("error");
  const back = new URL("/protocolo", url.origin);
  if (denied) {
    back.searchParams.set("assinatura", "psc_denied");
    return NextResponse.redirect(back, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  }
  const done = await finishCloudSignature({
    code: url.searchParams.get("code") ?? "",
    state: url.searchParams.get("state") ?? "",
  }).catch(() => ({ ok: false as const, code: "failed" }));
  back.searchParams.set("assinatura", done.ok ? "ok" : done.code);
  return NextResponse.redirect(back, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
