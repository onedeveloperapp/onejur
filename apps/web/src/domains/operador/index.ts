// The one door of the operator's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export { inviteFounder, revokeFounding } from "./commands.ts";
export { readFoundingInvitations, type FoundingInvitation } from "./queries.ts";
export { refusal as operatorRefusal, t as operatorWords, type OperadorKey } from "./views/words.ts";
