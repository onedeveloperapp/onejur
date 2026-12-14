// A package of files as one ZIP (parity TB-072: the filing package downloaded whole, in its order and names): the
// names as given, PDFs stored as they are (a PDF is already compressed), nothing read or changed.
import { zipSync } from "fflate";

export function zipFiles(files: readonly { name: string; bytes: Uint8Array }[]): Uint8Array {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const file of files) entries[file.name] = [file.bytes, { level: 0 }];
  return zipSync(entries);
}
