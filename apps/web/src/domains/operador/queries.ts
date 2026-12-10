// The operator's reads (docs/PLANO.md 4.2, "O operador"): in the operator's transaction, through admin, which refuses
// anyone who is not an operator at aal2. The account of a firm and its counts, never its content (D43).
import { operatorRead, type Claims, type Viewer } from "../../infra/db.ts";

export interface FoundingInvitation {
  id: string;
  email: string;
  firm_name: string;
  state: "open" | "used" | "revoked" | "expired";
  created_at: Date;
  expires_at: Date;
  firm_id: string | null;
}

/** The invitations to found a firm, newest first, with who reads. */
export async function readFoundingInvitations(
  claims: Claims,
): Promise<{ viewer: Viewer; invitations: FoundingInvitation[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<FoundingInvitation[]>`select * from admin.founding_invitations()`] as const,
  );
  return { viewer, invitations: results[0] };
}
