// The office suite that makes a firm's Word letterhead a PDF (parity ID-033, IA-062; rule 3): LibreOffice behind
// Gotenberg, the service `office` beside the worker on OneJur's server, reached at OFFICE_URL on the services' own
// network and by nothing else. Where no suite stands (a developer's machine, the tests), OFFICE_FAKE=1 offers the
// stand-in in its place for a firm on its simulators (the user, 2026-12-16), which production never honours
// (infra/stand-in.ts). With neither, there is no converter, and a Word letterhead waits for one until its tries end.
import { fakeConverter, gotenbergConverter, type OfficeConverter } from "@onejur/documents/office";
import { firmStandIn } from "./stand-in.ts";

let replaced: OfficeConverter | null | undefined;

/** The suite that converts a firm's letterhead, for a firm whose switch is `simulated`, or null where none stands. */
export function officeConverter(simulated: boolean): OfficeConverter | null {
  if (replaced !== undefined) return replaced;
  const url = process.env.OFFICE_URL?.trim();
  if (url) return gotenbergConverter({ url, timeoutMs: 120_000 });
  return firmStandIn("OFFICE_FAKE", simulated) ? fakeConverter() : null;
}

/** Only the seam tests replace the converter; undefined goes back to the environment's. */
export function replaceOfficeConverter(next: OfficeConverter | null | undefined): void {
  replaced = next;
}
