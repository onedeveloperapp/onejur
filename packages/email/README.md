# @onejur/email

E-mail behind an interface (rule 3), the first adapter of the new tree and the pattern the others follow:
`src/types.ts` (what any provider does), `src/providers/resend.ts` (the real one), `src/fake.ts` (in memory,
deterministic) and `src/contract.test.ts` (what both must do, Resend on answers recorded from its reference). Run with
`npm run test:adapters`, on `node --experimental-strip-types`.

- **Once.** Every message carries an `idempotencyKey`; Resend keeps it for 24 hours and turns a second try with the
  same message into the same send, and answers `invalid_idempotent_request` when the key comes with another message.
  The worker's key is the notice and the instant it was reserved (`noticeKey` in `apps/web/src/infra/notices.ts`).
- **Outcomes, never texts.** `sent` (with the provider's id), `refused` (the same message would be refused again),
  `retry` (not sent or not known: the same key may go again) and `seen` (the first may have gone: never again). Each
  carries a code, never the provider's words, which may repeat an address.
- **No SDK.** One REST call (`POST https://api.resend.com/emails`, read in its reference on 2026-12-09), the network
  given in, so the contract test runs offline and the worker bundle carries no SDK.
- **The frame** (`layout`): the HTML with inline styles and the plain text of every message, every value escaped. Its
  colors are the light tokens in hex, checked against the tokens' mirror by `apps/web/src/infra/email.test.ts`. The
  logo at the top of the card is the sender's to give (`frame.logo`, an absolute address and the size it is drawn at):
  the worker gives OneJur's, the PNG the brand's script derives from the light lockup (`EMAIL_LOGO` in
  `apps/web/src/infra/email.ts`), only where it knows the app's address (`APP_ORIGIN`).
- **In development** the worker uses the provider in memory when `RESEND_API_KEY` or `EMAIL_FROM` is missing: nothing
  reaches anyone, and the notice is marked sent with the reason `simulated`.
