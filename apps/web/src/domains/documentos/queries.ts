// The reads of the firm's files (docs/PLANO.md 5.1), under the policies: a file of another firm is not found.
import { read, type Claims, type Viewer } from "../../infra/db.ts";

export interface FileToOpen {
  bucket: string;
  path: string;
  name: string;
  mime: string;
}

/** A kept file of the reader's firm, to sign its download address; null when there is none to open. */
export async function readFileToOpen(
  claims: Claims,
  fileId: string,
): Promise<{ viewer: Viewer; file: FileToOpen | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<FileToOpen[]>`
          select bucket, path, name, mime from docs.files where id = ${fileId} and state = 'stored'`,
      ] as const,
  );
  return { viewer, file: viewer.ok ? (results[0][0] ?? null) : null };
}
