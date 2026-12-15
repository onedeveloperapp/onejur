// The vault of the firms' vendor tokens (parity ID-058): seal, open for a declared purpose, report, rotate; and the two
// custodies of a lawyer (parity ID-059, ID-060), each through a door of its own; and the MNI credential a court grants
// the firm (D53), through its own.
export { generateKey, openSecret, parseKeyring, sealSecret, VaultOpenError } from "@onejur/connectors/crypto";
export type { Keyring, KeyringResult, OpenFailure } from "@onejur/connectors/crypto";
export { checkPayload, hasCredentialKey, isCredentialName, Vault } from "@onejur/connectors/vault";
export type { OpenResult, RewrapReport, SealResult } from "@onejur/connectors/vault";
export {
  courtPublicOf,
  generateCourtKeyPair,
  openFromCourt,
  parseCourtKeyring,
  sealForCourt,
} from "@onejur/connectors/court";
export type { CourtKeyring, CourtKeyringResult } from "@onejur/connectors/court";
export { checkCourtLogin, checkUse, CLOUD_SIGNATURE_DAYS, Custody } from "@onejur/connectors/custody";
export type { CustodyOpenResult, CustodySealResult } from "@onejur/connectors/custody";
export { checkMniCredential, MNI_PFX_MAX_BYTES, MNI_PROVIDER, MniDoor, readPfx } from "@onejur/connectors/mni";
export type {
  MniCredential,
  MniOpenAnswer,
  MniOpenResult,
  MniSealResult,
  MniStore,
  PfxReading,
} from "@onejur/connectors/mni";
export type {
  CourtEnvelope,
  CustodyKind,
  CustodyOpenAnswer,
  CustodyPurpose,
  CustodySealed,
  CustodyStore,
  CustodyUse,
  Envelope,
  OwnedPlace,
  ReadAnswer,
  SealedPlace,
  SecretPayload,
  StoreAnswer,
  StoredConnection,
  VaultStore,
} from "@onejur/connectors/types";
