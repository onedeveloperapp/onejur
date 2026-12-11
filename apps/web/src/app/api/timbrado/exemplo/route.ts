// The page of example on the firm's letterhead (parity ID-033, IA-062): an invented text written inside the measure
// OneJur took of the paper, on the first page and on a following one, so the person sees the header, the footer and the
// margins before the paper is used. Anybody of the firm reads it, confirmed or not; the person's session reads the
// letterhead and the paper's file (the policies prove they are their firm's), and the app reads the paper's bytes with
// its own key. The PDF is drawn on each request and never kept, cached or sent on as a referrer.
import { BRAND } from "@onejur/content";
import { writeOnPaper, type PaperBlock } from "@onejur/documents/letterhead";
import { NextResponse } from "next/server";
import { readFileToOpen } from "../../../../domains/documentos/index.ts";
import { identityWords as t, readFirmLetterhead } from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { objectStore } from "../../../../infra/storage.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

/** Long enough for the first page and a following one, each with its paper. */
function sample(): PaperBlock[] {
  return [
    { kind: "title", text: t("letterhead.sample_doc") },
    { kind: "heading", text: t("letterhead.sample_heading") },
    ...Array.from({ length: 15 }, (_, index) => ({
      kind: "paragraph" as const,
      indent: true,
      text: t(index % 2 === 0 ? "letterhead.sample_text_a" : "letterhead.sample_text_b"),
    })),
  ];
}

export async function GET() {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const { viewer, letterhead } = await readFirmLetterhead(claims);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  const paper = letterhead?.state === "ready" ? letterhead.paper : null;
  if (!letterhead?.paper_file_id || !paper?.first || !paper.rest) {
    return NextResponse.json({ code: "paper_not_ready" }, { status: 404, headers: PRIVATE });
  }
  const { file } = await readFileToOpen(claims, letterhead.paper_file_id);
  if (!file) return NextResponse.json({ code: "paper_not_ready" }, { status: 404, headers: PRIVATE });
  const read = await objectStore(file.bucket).read(file.path);
  if (!read.ok) {
    return NextResponse.json({ code: "storage_unavailable" }, { status: 503, headers: PRIVATE });
  }
  const pdf = await writeOnPaper({ pdf: read.bytes, first: paper.first, rest: paper.rest }, sample(), {
    title: t("letterhead.sample_title"),
    producer: BRAND.name,
  });
  return new Response(pdf as unknown as BodyInit, {
    headers: {
      ...PRIVATE,
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="timbrado-exemplo.pdf"',
      "x-content-type-options": "nosniff",
    },
  });
}
