// A model of the library as a Word document (parity IA-058; docs/PLANO.md F5, the writer of Word on the server): the
// firm's own model or a platform's it may read, with its marks as they are, so the file is the model to read, print or
// change in Word. Written into the firm's letterhead when the firm sent it as a Word document and confirmed it; else
// on a page of its own. The person's session reads the model, the letterhead and its file (their firm's, by the
// policies), and the app reads the file's bytes with its own key. Drawn on each request, never kept nor cached.
import { DOCX_MIME } from "@onejur/documents/detect";
import { docxFileName, textDocx, textOnLetterheadDocx } from "@onejur/documents/docx-write";
import { NextResponse } from "next/server";
import { readModel } from "../../../../../../domains/biblioteca/index.ts";
import { readFileToOpen } from "../../../../../../domains/documentos/index.ts";
import { readFirmLetterhead } from "../../../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { objectStore } from "../../../../../../infra/storage.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ code: "model_not_found" }, { status: 404, headers: PRIVATE });
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const { viewer, model } = await readModel(claims, id, null);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  if (!model) return NextResponse.json({ code: "model_not_found" }, { status: 404, headers: PRIVATE });

  let paper: Uint8Array | null = null;
  const { letterhead } = await readFirmLetterhead(claims).catch(() => ({ letterhead: null }));
  if (letterhead?.confirmed_at && letterhead.source_mime === DOCX_MIME && letterhead.source_file_id) {
    const { file } = await readFileToOpen(claims, letterhead.source_file_id).catch(() => ({ file: null }));
    const read = file
      ? await objectStore(file.bucket)
          .read(file.path)
          .catch(() => null)
      : null;
    paper = read?.ok ? read.bytes : null;
  }
  const docx = (paper ? textOnLetterheadDocx(paper, model.body) : null) ?? textDocx(model.body);
  return new Response(docx as unknown as BodyInit, {
    headers: {
      ...PRIVATE,
      "content-type": DOCX_MIME,
      "content-disposition": `attachment; filename="${docxFileName(model.name, "modelo")}"`,
      "x-content-type-options": "nosniff",
    },
  });
}
