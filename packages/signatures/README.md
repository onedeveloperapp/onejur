# @onejur/signatures

Electronic signature of the documents a firm's client signs (the power of attorney, the fee agreement, the declarations), behind a provider interface (`docs/PLANO.md`, sections 4.6, 6 and 7).

This is not the lawyer's signature. A lawyer signs inside the court's own system when filing, with whatever certificate that system takes (A1, A3 or cloud). OneJur never receives a certificate, a PIN or a password.

## What is here

| File                       | What it is                                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/types.ts`             | `SignatureProvider` (`createEnvelope`, `getStatus`, `downloadSigned`), the envelope and its states, `EnvelopeNotSignedError`; `AccountSignatureProvider` (a firm's own account, which also cancels) with `SignatureAuthError` and `SignatureUnavailableError` (its status and a short code) |
| `src/fake.ts`              | `FakeSignatureProvider`: a test opens an envelope and plays the client with `sign`, `refuse` and `expire`                                                                                                                                                                                   |
| `src/providers/zapsign.ts` | `ZapSignProvider`: the firm's ZapSign account by its API token, `registerWebhook`, and `readZapSignWebhook` for a delivery                                                                                                                                                                  |
| `src/providers/d4sign.ts`  | `D4SignProvider`: the firm's D4Sign account by its `tokenAPI` (and `cryptKey` where the account enabled it) and its safe, `listSafes`, `d4signWebhookUrl` and `readD4SignWebhook` for a delivery                                                                                            |
| `src/contract.test.ts`     | What any provider must do. Runs against the fake and against stand-ins of ZapSign and of D4Sign that answer in the shapes of their references                                                                                                                                               |

`npm test -w @onejur/signatures` runs the contract.

## ZapSign

Read in ZapSign's API reference on 2026-10-09 (docs.zapsign.com.br): a document is made from a base64 PDF with its signers (`POST /api/v1/docs/`), read back with its status and each signer's `signed_at` (`GET /api/v1/docs/{token}/`; `pending`, `signed`, and `recusado` once refused), and its signed file is a link that lasts 60 minutes. The sandbox (`sandbox.api.zapsign.com.br`) answers the same and signs nothing with legal validity.

ZapSign does not sign the body of a webhook. When a firm connects, OneJur points the account's one webhook at `/api/webhooks/zapsign` with a header of its own (`x-onejur-webhook-secret`) carrying a random secret, sealed in the vault with the token. A delivery is taken only when it names an envelope OneJur opened (`external_id`) and carries that firm's secret, compared in constant time; what it says is never the state: the envelope is read again from ZapSign.

The token is the firm's (each firm pays its own ZapSign account), sealed in the vault (migration 0025) with the secret and the environment. OneJur sends the signing link itself (the client's page, the conversation): ZapSign writes to nobody.

A signer goes only with an e-mail or a phone (ZapSign's rule): the phone is sent with Brazil's 55 apart, also when it was typed with its area code and no 55, as a client's often is.

Checked against a real production account on 2026-12-17, with no document created: a token opens production or the sandbox, never both (the other answers 403); the webhook is made (`{ "id": <number> }`), takes its header (an empty JSON answer) and is deleted (an empty body), as the provider reads them. ZapSign's reference was read again that day for the document's calls and matches what is sent. The first document is the pilot's: each document the API creates counts in the account's plan, signed or not. It was refused: production asks the account for ZapSign's "Plano de API" and answers 402 to any document while it has none, before it reads the body ("É obrigatório contratar um Plano de API para utilizá-la em modo produção"). So connecting asks first, with a body that can never become a document (`apiPlanMissing`), and refuses such an account (`signature_api_plan`); a 402 on an envelope is `provider_plan_missing`, which the case says as the plan to take, not as a try to repeat.

## D4Sign

Read in D4Sign's API reference on 2026-11-17 (docapi.d4sign.com.br, its Markdown and OpenAPI pages, its public Postman collection, its official PHP SDK and its help center): a document goes into one of the account's safes from a base64 PDF (`POST /documents/{safe}/uploadbinary`), takes a webhook of its own (`POST /documents/{uuid}/webhooks`), its signers by e-mail (`createlist`, a `key_signer` each) and is sent to signature with no e-mail of D4Sign's (`sendtosigner`, `skip_email` "1"); each signer's own address comes from `GET /documents/{uuid}/signaturelink/{decoded key_signer}`. `GET /documents/{uuid}/list` reads the phase (`statusId`: 4 finished, 6 cancelled) and each signature; `download` hands a temporary address of the signed PDF; `cancel` ends one still waiting.

The keys go in the address of every call (`tokenAPI`, and `cryptKey` only where the account enabled it), so an address of a call is never logged. Production is secure.d4sign.com.br; the sandbox is an account of its own at sandbox.d4sign.com.br, signing nothing with legal validity, with its API turned on by D4Sign's support.

What shaped the provider, and what to check in the sandbox before production (the full list is in the research notes of 2026-11-17):

- **A limit of 10 calls an hour** per account by default ("Você terá um limite de 10 requisições por hora", raised by D4Sign's sales). A document costs four calls and one per signer, and the signed PDF one more. Its webhook says what happens, and the sweep asks a D4Sign envelope once a day (parity CA-050). The limit is read from a 429 or from D4Sign's words, but only in a refusal or in a success that is nothing but a message, never in a document's name or a signer's comment; an opening that meets it is given back to wait an hour (`provider_rate_limited`, `record_signature_retry` in the app), never failed.
- **Every signer is an e-mail address**, to which D4Sign sends a token at the moment of signing even when the address reaches the signer another way ("essa camada de segurança não pode ser removida"). A signer with no e-mail is refused before anything leaves (`signer_email_missing`).
- **The webhook comes as form data** and is taken here by the secret OneJur writes in its own address (`d4signWebhookUrl`): D4Sign's HMAC takes a third key of the account, and its pages disagree on what it covers. A delivery only says something happened; the document is read again.
- A document left half made by a refusal or a failure is cancelled at D4Sign before the error goes on. When the cancel meets the hour's limit too, the document stays in the safe as a draft nobody was sent.
- **Two signers on one e-mail** are refused before anything leaves (`signer_email_shared`): D4Sign would give them one code.
- **A 401 or "check api user"** is the keys' end (`D4SignAuthError`); **a 403** is an access refused (`provider_forbidden`: a safe or a document the API user may not reach), and **a 404 on the upload** is a safe D4Sign does not know (`safe_not_found`).
- `downloadSigned(id, known)` takes the state the caller just read, so the download asks no status again.
- D4Sign takes no minor as a signer of their own: a paper a minor of 16 or 17 signs beside who assists them (parity CA-052) is to be checked in the sandbox.
- To check: whether `createlist` and `/list` answer one object or a list for several signers (both are read), the order `/list` gives the signers (who signed when is read by the order of their `key_signer`), what D4Sign answers once its limit is reached, the encoding of the webhook's form, and what a signer still receives with `skip_email`.

None of it ran against D4Sign yet: the provider is proven with the stand-in, and the pilot firm's sandbox account is where it gets checked.

## In the app

Migration 0054 holds the envelopes (`docs.signature_envelopes`): reserved by OneJur alone where the firm lets it (`send_signature_papers`, auto by default) or by a person, opened by `docs.signature_open`, read again by `docs.signature_sync` (a webhook, a person's ask, or the hourly net: every 6 hours at ZapSign, once a day at D4Sign), signed when the provider says so (the signed PDF kept in the firm's files with its hash, and the case's advance asked in the same transaction), or ended; a cancel is told to the provider by `docs.signature_cancel`. The providers are built in `apps/web/src/infra/signatures.ts`, the token opened from the vault for one declared use.

In development, `SIGNATURES_SIMULATOR=1` lets a firm connect the signature platform's stand-in in Conexões: it keeps what a vendor would in `docs.simulated_envelopes`, the client signs or refuses on its page (`/simulador/assinatura/{id}/{n}`), and it calls back as a webhook would. Production never honours it.

Connecting an account (2026-12-17): in Conexões and in the firm's setup (the step Assinatura), who manages the firm gives the token (and, for D4Sign, the `cryptKey` and the safe, chosen from `listSafes` when the account has several); `checkSignatureAccount` in the app reads the account once, points its webhook at OneJur with a new secret (ZapSign: `registerWebhook`, the old one deleted; D4Sign: each document's own address, `d4signWebhookUrl`, with `d4signKeyMatches` to take a delivery) and seals the token with the secret in the vault, the secret's SHA-256 kept in the connection's metadata. `/api/webhooks/zapsign` and `/api/webhooks/d4sign` take a delivery only for an open envelope of that method whose connection's hash matches, and then queue `docs.signature_sync`; a delivery for an envelope OneJur does not know answers 200 and does nothing.

Still to come: the D4Sign limit as a source in `ops.sources`; gov.br and e-Notariado, where the client signs elsewhere and a person confirms the file; the minor of 16 or 17 signing beside who assists them.

## Rules

- An envelope is opened only after the database reserved it (claim, then send): a retried job never sends two signing requests for the same document version.
- A refused or expired envelope never becomes signed. A new version of the document opens a new envelope.
- The signed file is stored with its hash; the case shows the hash, never trusts a file name.
