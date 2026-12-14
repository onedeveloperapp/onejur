// `/api/extensao/v1/...`: the calls of the lawyer's browser extension (parity TB-098 to TB-101; the owner of ONE,
// 2026-11-20, the second of the three ways to file). Each call carries the token the extension took when the lawyer
// linked it, which the database checks; linking takes the code OneJur showed the lawyer. What each call does is
// domains/tribunais/extension-api.ts. Nothing here is cached, and no body larger than a court's screen is read.
import { NextResponse } from "next/server";
import { EXTENSION_VERSION_HEADER, handleExtensionCall } from "../../../../../domains/tribunais/index.ts";

export const dynamic = "force-dynamic";
// A court's screen is read by the worker while the call waits.
export const maxDuration = 60;

const NO_STORE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const MOST_BYTES = 1_000_000;

async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get("content-length") ?? "0") > MOST_BYTES) return null;
  try {
    const text = await request.text();
    if (text.length > MOST_BYTES) return null;
    const parsed = (text ? JSON.parse(text) : {}) as unknown;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function answer(request: Request, method: "GET" | "POST", params: Promise<{ rota?: string[] }>) {
  const { rota } = await params;
  try {
    const result = await handleExtensionCall({
      method,
      path: rota ?? [],
      authorization: request.headers.get("authorization"),
      version: request.headers.get(EXTENSION_VERSION_HEADER),
      body: method === "POST" ? await bodyOf(request) : null,
    });
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE });
  } catch {
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}

export function GET(request: Request, { params }: { params: Promise<{ rota?: string[] }> }) {
  return answer(request, "GET", params);
}

export function POST(request: Request, { params }: { params: Promise<{ rota?: string[] }> }) {
  return answer(request, "POST", params);
}
