// Every read of the identity domain (docs/PLANO.md 5.1): the invitation a link opens, read by the server's own role
// before anyone signs in, and the invitations addressed to the person, in the one transaction of read().
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";

export type FirmFunction = "socio" | "advogado" | "controladoria" | "atendimento";
export type FirmRole = "owner" | "admin" | "member";

export interface InvitationPreview {
  invitation_id: string;
  kind: "found" | "join";
  state: "open" | "used" | "revoked" | "expired";
  /** The invited address: for the server only (the sign-up), masked before any page. */
  email: string;
  firm_name: string | null;
  inviter_name: string | null;
  role: FirmRole;
  firm_function: FirmFunction | null;
  expires_at: Date;
}

/** The invitation a token opens, or null when it opens none. */
export async function readInvitation(token: string): Promise<InvitationPreview | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/u.test(token)) return null;
  const rows = await asServer((tx) => tx<InvitationPreview[]>`select * from api.invitation_preview(${token})`);
  return rows[0] ?? null;
}

export interface MyInvitation {
  id: string;
  kind: "found" | "join";
  firm_name: string | null;
  inviter_name: string | null;
  role: FirmRole;
  firm_function: FirmFunction | null;
  expires_at: Date;
}

/** The open invitations addressed to the person's confirmed e-mail, with who reads. */
export async function readMyInvitations(claims: Claims): Promise<{ viewer: Viewer; invitations: MyInvitation[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<MyInvitation[]>`select * from api.my_invitations()`] as const,
  );
  return { viewer, invitations: results[0] };
}

/** Who reads, alone: the pages of the door ask it to know where the person stands. */
export async function readViewer(claims: Claims): Promise<Viewer> {
  const { viewer } = await read(claims, () => [] as const);
  return viewer;
}

export interface TeamPerson {
  user_id: string;
  display_name: string | null;
  email: string | null;
  role: FirmRole;
  firm_function: FirmFunction;
  joined_at: Date;
  is_me: boolean;
}

export interface TeamInvitation {
  invitation_id: string;
  email: string;
  role: FirmRole;
  firm_function: FirmFunction | null;
  inviter_name: string | null;
  created_at: Date;
  expires_at: Date;
}

export interface Seats {
  members: number;
  invitations: number;
  /** The most people and open invitations the plan allows, or null when it sets none. */
  seats_max: number | null;
  plan_name: string;
}

/** The firm's people, its open invitations (empty but for who manages it) and its seats, in one transaction. */
export async function readTeam(
  claims: Claims,
): Promise<{ viewer: Viewer; people: TeamPerson[]; invitations: TeamInvitation[]; seats: Seats | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<TeamPerson[]>`select * from api.my_team()`,
        tx<TeamInvitation[]>`select * from api.team_invitations()`,
        tx<Seats[]>`select * from api.my_seats()`,
      ] as const,
  );
  const [people, invitations, seats] = results;
  return { viewer, people, invitations, seats: seats[0] ?? null };
}
