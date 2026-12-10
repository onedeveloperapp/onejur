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
export { acceptInvitation, foundFirm, invite, revokeInvitation } from "./commands.ts";
export {
  readInvitation,
  readMyInvitations,
  readViewer,
  type FirmFunction,
  type FirmRole,
  type InvitationPreview,
  type MyInvitation,
} from "./queries.ts";
export { gateFor, maskEmail, nameOk, passwordMissing, safeNext, type PasswordRule } from "./rules.ts";
export { refusal as identityRefusal, t as identityWords, type IdentidadeKey } from "./views/words.ts";
