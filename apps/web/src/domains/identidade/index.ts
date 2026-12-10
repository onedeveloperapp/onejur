// The one door of the identity domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export {
  answerChallenge,
  confirmFactor,
  openLink,
  resendFromInvitation,
  sendPasswordLink,
  setNewPassword,
  signOut,
  signUpFromInvitation,
  startFactor,
  type FactorStart,
} from "./auth.ts";
export {
  acceptInvitation,
  foundFirm,
  invite,
  leaveFirm,
  removeMember,
  revokeInvitation,
  setMemberFunction,
  setMemberRole,
  transferOwnership,
} from "./commands.ts";
export {
  readInvitation,
  readMyInvitations,
  readTeam,
  readViewer,
  type FirmFunction,
  type FirmRole,
  type InvitationPreview,
  type MyInvitation,
  type Seats,
  type TeamInvitation,
  type TeamPerson,
} from "./queries.ts";
export {
  gateFor,
  maskEmail,
  nameOk,
  passwordMissing,
  safeNext,
  teamActions,
  type PasswordRule,
  type TeamActions,
} from "./rules.ts";
export { refusal as identityRefusal, t as identityWords, type IdentidadeKey } from "./views/words.ts";
