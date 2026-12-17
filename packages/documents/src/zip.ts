// A package of files as one ZIP (parity TB-072: the filing package downloaded whole, in its order and names): the
// names as given, PDFs stored as they are (a PDF is already compressed), nothing read or changed. A firm's site
// (parity MK-060) is kept as one ZIP of its pages, compressed, and opened again by the server that serves it.
import { unzipSync, zipSync } from "fflate";

export interface ZipOptions {
  /** 0 stores the files as they are (the default); 6 compresses text, as a site's pages. */
  level?: 0 | 6;
}

export function zipFiles(files: readonly { name: string; bytes: Uint8Array }[], options: ZipOptions = {}): Uint8Array {
  const level = options.level ?? 0;
  const entries: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const file of files) entries[file.name] = [file.bytes, { level }];
  return zipSync(entries);
}

/** The files of a ZIP, in its order, folders left out; at most `maxBytes` once opened (a ZIP that grows past it is refused). */
export function unzipFiles(zip: Uint8Array, maxBytes = 200 * 1024 * 1024): { name: string; bytes: Uint8Array }[] {
  let total = 0;
  const opened = unzipSync(zip, {
    filter: (file) => {
      total += file.originalSize;
      if (total > maxBytes) throw new Error("zip_too_large");
      return !file.name.endsWith("/");
    },
  });
  return Object.entries(opened).map(([name, bytes]) => ({ name, bytes }));
}
