// The office suite that makes a firm's Word letterhead a PDF (parity ID-033, IA-062; rule 3): LibreOffice behind
// Gotenberg, the service `office` beside the worker on OneJur's server, reached at OFFICE_URL on the services' own
// network and by nothing else. Where no suite stands (a developer's machine, the tests), OFFICE_FAKE=1 puts the
// stand-in in its place, which production never honours (infra/stand-in.ts). With neither, there is no converter, and a
// Word letterhead waits for one until its tries end.
import { fakeConverter, gotenbergConverter, type OfficeConverter } from "@onejur/documents/office";
import { standIn } from "./stand-in.ts";

let replaced: OfficeConverter | null | undefined;

export function officeConverter(): OfficeConverter | null {
  if (replaced !== undefined) return replaced;
  const url = process.env.OFFICE_URL?.trim();
  if (url) return gotenbergConverter({ url, timeoutMs: 120_000 });
  return standIn("OFFICE_FAKE") ? fakeConverter() : null;
}

/** Only the seam tests replace the converter; undefined goes back to the environment's. */
export function replaceOfficeConverter(next: OfficeConverter | null | undefined): void {
  replaced = next;
}
