// The client's signature, the worker's side (docs/PLANO.md 4.6; parity CA-049, CA-050, CA-054): what an envelope's
// work reads of it. The provider of the firm's account, and the stand-in, are built in infra/signatures.ts.
import type { Sql } from "postgres";

/** An envelope as worker.signature_target gives it. */
export interface SignatureTarget {
  id: string;
  org_id: string;
  case_id: string;
  method: "zapsign" | "d4sign" | "simulador";
  connection_id: string | null;
  provider_id: string | null;
  state: string;
  checked_at: string | null;
  provider_told_at: string | null;
  document: {
    title: string;
    code: string;
    version: number;
    bucket: string;
    path: string;
    case_number: number;
  };
  signers: {
    party_id: string;
    name: string;
    email: string | null;
    phone: string | null;
    sign_url: string | null;
    signed_at: string | null;
  }[];
}

export async function signatureTarget(sql: Sql, envelope: string): Promise<SignatureTarget | null> {
  const [row] = await sql<{ t: SignatureTarget | null }[]>`select worker.signature_target(${envelope}::uuid) as t`;
  return row?.t ?? null;
}
