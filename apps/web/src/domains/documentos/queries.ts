// The reads of the firm's files (docs/PLANO.md 5.1), under the policies: a file of another firm is not found.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";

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

/** What anybody learns of a document OneJur issued, by its code (parity CA-059): never its title nor its content. */
export interface Verification {
  firm: string;
  kind: string;
  version: number;
  issued_at: string;
  state: "issued" | "revoked";
  revoked_at: string | null;
  replaced_at: string | null;
  sha256: string;
}

const CODE = /^[A-HJKMNP-Z2-9]{12}$/u;

/** A code checked by the app's server role, which holds no session; null for one that names nothing. */
export async function readVerification(code: string): Promise<Verification | null> {
  if (!CODE.test(code)) return null;
  const rows = await asServer((tx) => tx<{ v: Verification | null }[]>`select api.verify_document(${code}) as v`);
  return rows[0]?.v ?? null;
}
