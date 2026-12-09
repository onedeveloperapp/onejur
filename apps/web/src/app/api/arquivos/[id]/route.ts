// Opening a file of the firm (parity CA-055): the person's session reads the row (the policies prove it is their
// firm's), then the app signs an address of one minute and sends the browser there. The bytes never pass through the
// app, and the address, which works with no key, is never cached nor sent on as a referrer.
import { NextResponse } from "next/server";
import { readFileToOpen } from "../../../../domains/documentos/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { objectStore } from "../../../../infra/storage.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
/** Long enough to open the file, short enough not to be passed on. */
const OPEN_SECONDS = 60;
const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!UUID.test(id)) return NextResponse.json({ code: "file_not_found" }, { status: 404, headers: PRIVATE });
  const { viewer, file } = await readFileToOpen(claims, id);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  if (!file) return NextResponse.json({ code: "file_not_found" }, { status: 404, headers: PRIVATE });
  const signed = await objectStore(file.bucket).signDownload(file.path, OPEN_SECONDS, file.name);
  if (!signed.ok) {
    const missing = signed.code === "not_found";
    return NextResponse.json(
      { code: missing ? "file_not_found" : "storage_unavailable" },
      { status: missing ? 404 : 503, headers: PRIVATE },
    );
  }
  return NextResponse.redirect(signed.url, { status: 303, headers: PRIVATE });
}
