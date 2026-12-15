// A receipt or a statement of account issued to the client, handed over by their link (FI-064): the database says it
// is theirs (api.link_paper_file, the token resolved again), then the app signs an address of one minute and sends the
// browser there. The bytes never pass through the app, and the address is never cached nor sent on as a referrer.
import { NextResponse } from "next/server";
import { readLinkPaperFile } from "../../../../../../domains/financeiro/index.ts";
import { objectStore } from "../../../../../../infra/storage.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const OPEN_SECONDS = 60;
const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

export async function GET(_request: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ code: "not_found" }, { status: 404, headers: PRIVATE });
  const file = await readLinkPaperFile(token, id);
  if (!file) return NextResponse.json({ code: "not_found" }, { status: 404, headers: PRIVATE });
  const signed = await objectStore(file.bucket).signDownload(file.path, OPEN_SECONDS, file.name);
  if (!signed.ok) {
    const missing = signed.code === "not_found";
    return NextResponse.json(
      { code: missing ? "not_found" : "storage_unavailable" },
      { status: missing ? 404 : 503, headers: PRIVATE },
    );
  }
  return NextResponse.redirect(signed.url, { status: 303, headers: PRIVATE });
}
