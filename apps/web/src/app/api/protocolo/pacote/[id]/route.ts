// A lawsuit's filing package as one ZIP (parity TB-072, TB-080): its files in the order and under the names the court's
// system reads best, for the lawyer who files by hand. The person's session reads which files (their firm's), and the
// app reads their bytes with its own key. Drawn on each request, never kept nor cached.
import { zipFiles } from "@onejur/documents/zip";
import { NextResponse } from "next/server";
import { readPackageFiles } from "../../../../../domains/tribunais/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { objectStore } from "../../../../../infra/storage.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ code: "package_not_found" }, { status: 404, headers: PRIVATE });
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const pkg = await readPackageFiles(claims, id).catch(() => null);
  if (!pkg) return NextResponse.json({ code: "package_not_found" }, { status: 404, headers: PRIVATE });
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const file of pkg.files) {
    const read = await objectStore(file.bucket)
      .read(file.path)
      .catch(() => null);
    if (!read?.ok) return NextResponse.json({ code: "file_unavailable" }, { status: 503, headers: PRIVATE });
    files.push({ name: file.name, bytes: read.bytes });
  }
  return new Response(zipFiles(files) as unknown as BodyInit, {
    headers: {
      ...PRIVATE,
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="pacote-caso-${pkg.case_number ?? "processo"}.zip"`,
      "x-content-type-options": "nosniff",
    },
  });
}
