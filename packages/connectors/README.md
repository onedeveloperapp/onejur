# @onejur/connectors

The vault of the firms' vendor tokens (parity ID-058; docs/PLANO.md 4.2), and the two custodies of a lawyer (ID-059,
ID-060). A firm connects its accounts at its vendors
(its WhatsApp Business account, its signature platform, its calendar), and OneJur needs a vendor's API token to act on
each of them. This package seals those tokens, opens them for a piece of work, and reseals them when the key rotates.

- **Never a lawyer's own credential.** A password, a PIN, a one-time code or its seed, a certificate or a private key is
  refused by name before anything is sealed (`isCredentialName`, the same rule as `private.is_credential_name` in the
  database), and a test of the catalog refuses a column named for one in any of OneJur's schemas. The two custodies the
  owner decided (root `CLAUDE.md`, "Safety") are connections of the lawyer with doors of their own, and the firm's MNI
  credential (D53) a connection of the firm with its own: the general read refuses them and the rotation never reseals
  them.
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

## The two custodies of a lawyer

What an automation of OneJur needs of a lawyer (parity ID-059, ID-060; the owner, 2026-10-14 and 2026-11-20) is kept as
a connection of that lawyer, through `Custody` (`src/custody.ts`) and the doors `worker.custody_*` and
`worker.batch_code_*`, never through `Vault`:

- **The cloud signature**: the token of a signature session the lawyer's PSC hands back, sealed with `VAULT_KEYS` for at
  most 7 days. Never the certificate, its key or the factors that unlock it. Opened to test it once, within 15 minutes
  of the seal (`authorization.check`), or to sign the files of a package, named by their SHA-256 (`filing.package`).
- **The court login**: a login and a password, nothing else (`checkCourtLogin`), sealed with the browser's public key
  (`COURT_LOGIN_PUBLIC_KEYS`, `src/court.ts`: X25519 with a key made for each seal, HKDF-SHA256, AES-256-GCM with the
  place as authenticated data). The app that takes it cannot read it back; only OneJur's browser process holds
  `COURT_LOGIN_KEYS` and opens it, to test it (`login.check`) or for a batch the lawyer approved (`filing.batch`). The
  court's code of a batch is typed by the lawyer each time, sealed to that batch, handed once and gone in two minutes.
  A private key taken out ends the logins it opened: they are never resealed.
- **Every opening is declared in the same call and kept** (`core.custody_uses`), with what came of it (`finish`). A
  seal nothing opens ends the custody; so do the PSC's or the court's refusal (`end`), the lawyer, a sócio or who
  manages the firm, and the lawyer leaving the firm or ceasing to be one of its lawyers.
- **The server seals only for the lawyer it acts for** (`OwnedPlace`): a seal under another person's custody is not
  found.

## The firm's MNI credential

What a court asks for the firm to file through its channel for machines (parity TB-009, TB-A01; the owner, 2026-12-15,
D53) is kept as a connection of the firm (`mni.<court>`), never of a lawyer, through `MniDoor` (`src/mni.ts`):

- **Two kinds, the court's choice**: the manifestante's identifier and password the court grants the firm as an entity,
  or the firm's own e-CNPJ A1 (its PFX and the PFX's password, at most 12 KB) as the TLS client certificate. The app
  reads the PFX first (`readPfx`) and takes it only for the firm's own CNPJ, still valid, never a person's e-CPF nor an
  authority. Never a lawyer's personal login: a court whose MNI only knows each lawyer's CPF and password stays out.
- **Given by who manages the firm**, at the second factor, and sealed with the browser's public key, as a court login:
  the app that takes it never reads it back. Only OneJur's browser process opens it, for a batch a lawyer approved,
  with the use declared in the same call (`filing.mni`) and what came of it kept (`finish`).
- One credential per court serves every lawyer of the firm: it says who transmits, and each petition goes signed by
  its own lawyer (the cloud signature). The general `seal` keeps refusing a password or a certificate.

## Files

| File             | What it holds                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `src/crypto.ts`  | `parseKeyring`, `sealSecret`, `openSecret`, `generateKey`                                    |
| `src/vault.ts`   | `Vault` (seal, open, openAnswer, report, rewrap), `checkPayload`, `isCredentialName`         |
| `src/types.ts`   | `Envelope`, `CourtEnvelope`, `SecretPayload`, the `VaultStore` and `CustodyStore` interfaces |
| `src/court.ts`   | `parseCourtKeyring`, `generateCourtKeyPair`, `sealForCourt`, `openFromCourt`                 |
| `src/custody.ts` | `Custody` (the two custodies' doors), `checkUse`, `checkCourtLogin`                          |
| `src/fake.ts`    | `FakeVaultStore`: the store in memory, with the rules of the database's, custodies too       |
| `src/mni.ts`     | `MniDoor` (seal, open, finish), `checkMniCredential`, `readPfx`, the `MniStore` interface    |

The stores over the database are `apps/web/src/infra/vault.ts` and `apps/web/src/infra/custody.ts`, the one way to a
vault or a custody in the app and the worker.

## Tests

`npm run test:adapters`: sealing and opening, binding to the place, tampering, the refusal of credential names, the
keyring, rotation, validity, custodies apart, the record of every read, and the custodies' own rules (the court seal,
the declared use, the 7 days, the test once, the batch's code once in two minutes, the end of a seal nothing opens), and
the MNI door's (each kind's fields, the PFX read with its password, the seal only the browser opens). No key and no
database. The database side is `packages/db/tests/core/conexoes.sql`, `custodias.sql` and `lawsuits/mni.sql`.
