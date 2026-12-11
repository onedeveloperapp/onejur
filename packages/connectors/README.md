# @onejur/connectors

The vault of the firms' vendor tokens (parity ID-058; docs/PLANO.md 4.2). A firm connects its accounts at its vendors
(its WhatsApp Business account, its signature platform, its calendar), and OneJur needs a vendor's API token to act on
each of them. This package seals those tokens, opens them for a piece of work, and reseals them when the key rotates.

- **Never a lawyer's own credential.** A password, a PIN, a one-time code or its seed, a certificate or a private key is
  refused by name before anything is sealed (`isCredentialName`, the same rule as `private.is_credential_name` in the
  database), and a test of the catalog refuses a column named for one in any of OneJur's schemas. The two custodies the
  owner decided (root `CLAUDE.md`, "Safety") are connections of the lawyer with doors of their own: the general read
  refuses them and the rotation never reseals them.
- **Sealed in the server** with AES-256-GCM, under a fresh 12-byte nonce, with a key that never enters the database:
  `VAULT_KEYS` in the environment of the app and of the worker.
- **Bound to its place**: the firm and the connection are the additional authenticated data
  (`onejur-vault/v1/<firm>/<connection>`), so a sealed token copied under another account, or another firm, does not
  open. Every call to the store names both as well.
- **Behind the definer functions only** (`worker.vault_*`, over `custody.secrets`, a schema the API does not expose):
  no role reads the table of sealed tokens, not the service's either. Every read records what it was for in the trail.
  A caller opens once per batch of work and keeps the token in memory for that batch only.
- **Valid for as long as the vendor says**: a token past its validity is discarded when it is asked for, and at the
  instant itself by `core.connection_expire`.
- **Out of every copy OneJur makes** (D46): a restore never needs it, the firm reconnects instead.

## Keys and rotation

`VAULT_KEYS` holds `version:base64` pairs, comma separated, each a key of 32 random bytes (`generateKey()`). The highest
version seals; every listed version opens. To rotate:

1. Add the next version (`3:<new key>,2:<current key>`) to the app's and the worker's environment.
2. The worker, at its start, says the version it seals with (`worker.vault_key_seen`), and `custody.rekey` reseals every
   token an older version sealed, a batch per run, until none is left.
3. After a run with nothing pending, remove the old version.

A token sealed by a key that is no longer listed cannot be opened by anything; the rotation reports it instead of
skipping it in silence. A custody is never resealed: a key taken away ends it, and the lawyer gives it again.

## Files

| File            | What it holds                                                                        |
| --------------- | ------------------------------------------------------------------------------------ |
| `src/crypto.ts` | `parseKeyring`, `sealSecret`, `openSecret`, `generateKey`                            |
| `src/vault.ts`  | `Vault` (seal, open, openAnswer, report, rewrap), `checkPayload`, `isCredentialName` |
| `src/types.ts`  | `Envelope`, `SecretPayload`, the `VaultStore` interface                              |
| `src/fake.ts`   | `FakeVaultStore`: the store in memory, with the rules of the database's              |

The store over the database is `apps/web/src/infra/vault.ts`, the one way to a vault in the app and the worker.

## Tests

`npm run test:adapters`: sealing and opening, binding to the place, tampering, the refusal of credential names, the
keyring, rotation, validity, custodies apart, and the record of every read. No key and no database. The database side
is `packages/db/tests/core/conexoes.sql`.
