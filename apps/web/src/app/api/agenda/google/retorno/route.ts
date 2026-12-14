// The return from Google (parity TB-055): the firm's calendar connected in the person's own session, and they land on
// Conexões, which says what came of it. Nothing of the code nor the grant is logged or kept here.
import { NextResponse } from "next/server";
import { finishGoogleCalendar } from "../../../../../domains/tribunais/index.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = new URL("/settings/conexoes", url.origin);
  if (url.searchParams.get("error")) {
    back.searchParams.set("agenda", "calendar_denied");
  } else {
    const done = await finishGoogleCalendar({
      code: url.searchParams.get("code") ?? "",
      state: url.searchParams.get("state") ?? "",
    }).catch(() => ({ ok: false as const, code: "failed" }));
    back.searchParams.set("agenda", done.ok ? "ok" : done.code);
  }
  return NextResponse.redirect(back, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
