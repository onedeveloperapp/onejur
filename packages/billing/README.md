# @onejur/billing

OneJur's own subscription behind an interface (rule 3; D6), in the mould of `@onejur/storage`: `src/types.ts` (what
any provider does), `src/providers/asaas.ts` (Asaas over its REST API v3), `src/fake.ts` (in memory, deterministic, the
provider's stand-in on both sides), `src/events.ts` (the webhook, read with no network), `src/reference.ts` (whose a
subscription is) and `src/contract.test.ts` (what each must do). Run with `npm run test:adapters`, on
`node --experimental-strip-types`.

- **OneJur bills only itself.** A firm's recurring subscription in reais, monthly or yearly, by Pix or card. OneJur
  never moves a firm's money, and never sees a card: it is typed on the provider's own page (`invoiceUrl`). A Pix is
  paid on OneJur's own page from the charge's code (`pixCode`), or on the provider's.
- **Money in cents, days in Brasília.** Every value is an integer of cents; the provider's reais are made and read at
  its door (`toReais`, `toCents`). A day is `YYYY-MM-DD`; a Pix code's expiry, which the provider writes in Brasília's
  time with no offset, is read with `-03:00`.
- **No idempotency key at the provider.** Its reference documents none and lets a customer be made twice, so a call
  repeated after no answer finds what the first one made: the customer by the firm's id (`externalReference`), then
  by the document, stamped with the firm when found that way; the subscription by its customer and its reference,
  while it is live (`adopted`). The command that starts one is claimed in the database before it calls.
- **A subscription that exists is never a failure.** Once it is made, a first charge or a Pix code that could not be
  read comes back null, and `openCharge` reads it later (the oldest overdue charge, else the oldest pending).
- **The reference** packs the firm and the plan it started on (`onejur:<firm>:<plan>`); anything else reads as null.
  The database's own row is the truth of the plan after a change of tier; the reference names the firm of an event
  whose subscription the database does not know.
- **Codes, never texts.** `document_invalid`, `not_found`, `refused` (the call itself: a wrong key, a payload the
  provider does not take; the provider's own code kept in `detail` for the record) and `unavailable` (no answer, 429 or
  5xx: the same call may go again).
- **The webhook.** The token configured for it comes in `asaas-access-token` (32 to 255 characters, no space), compared
  in constant time (`tokenOk`); an unset token refuses every delivery. A delivery may come more than once with the same
  `id`, so the inbox keeps an id once. `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED` are `paid` (the charge's due day is the
  start of the cycle it pays), `PAYMENT_OVERDUE`/`PAYMENT_CREDIT_CARD_CAPTURE_REFUSED` `failed`, refunds and chargebacks
  `reverted`, `SUBSCRIPTION_DELETED`/`SUBSCRIPTION_INACTIVATED` `canceled`, and everything else `ignored`, kept by its id
  all the same. Fifteen failed deliveries in a row may pause the provider's queue: the route answers 200 once the
  event is kept, and 503 only when it could not keep it.
- **No SDK.** The REST calls by hand, the network given in, a `User-Agent` sent because the provider asks it of every
  account opened since 2024. Only `apps/web/src/infra/billing.ts` builds the provider and reads its keys; with no
  `ASAAS_API_KEY` the app runs on the fake.
- **Written from the reference, not yet run against Asaas** (the sandbox key is the owner's). Read in its reference on
  2026-12-10: the key's and the token's headers, the `User-Agent`, the error body, the subscription's and the customer's
  fields, the payments of a subscription filtered by `status`, the Pix code's fields, the webhook's body, events and
  delivery. Taken from ONE's provider, not found in the reference: a subscription's `endDate` set to null to undo a
  scheduled end, the refusal of a return address the account has not registered, the list of Pix keys and the code of
  an invalid CPF or CNPJ. The first run against the sandbox checks these and records its answers into the contract.
