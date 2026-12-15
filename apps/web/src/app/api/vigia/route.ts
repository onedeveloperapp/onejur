// The Vercel's watch (docs/PLANO.md 4.5; parity OP-052): a scheduled route, every ten minutes (apps/web/vercel.json),
// that only the Vercel's scheduler calls, with `Authorization: Bearer <CRON_SECRET>`. It asks the database for the
// worker's last beat and tells the operators, at most once per condition and hour, what the worker cannot tell of
// itself. Without CRON_SECRET it answers that it is not set up, and does nothing. With `?ensaio=falha` it fails on
// purpose, with a 500, so the staging proves the app's failures reach the operator (onRequestError counts them; five
// in 15 minutes become an e-mail, docs/PLANO.md F9).
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { watchPlatform } from "../../../domains/plataforma/index.ts";

export const dynamic = "force-dynamic";

function allowed(request: NextRequest, secret: string): boolean {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ ok: false, code: "not_set_up" }, { status: 503 });
  if (!allowed(request, secret)) return NextResponse.json({ ok: false, code: "unauthorized" }, { status: 401 });
  if (request.nextUrl.searchParams.get("ensaio") === "falha") throw new Error("watch_drill");
  const result = await watchPlatform();
  return NextResponse.json(
    { ok: result.conditions.length === 0, ...result },
    { headers: { "cache-control": "no-store" } },
  );
}
