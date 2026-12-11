// The vault of the firms' vendor tokens (parity ID-058): seal, open for a declared purpose, report, rotate.
export { generateKey, openSecret, parseKeyring, sealSecret, VaultOpenError } from "@onejur/connectors/crypto";
export type { Keyring, KeyringResult, OpenFailure } from "@onejur/connectors/crypto";
export { checkPayload, hasCredentialKey, isCredentialName, Vault } from "@onejur/connectors/vault";
export type { OpenResult, RewrapReport, SealResult } from "@onejur/connectors/vault";
export type {
  Envelope,
  ReadAnswer,
  SealedPlace,
  SecretPayload,
  StoreAnswer,
  StoredConnection,
  VaultStore,
} from "@onejur/connectors/types";
