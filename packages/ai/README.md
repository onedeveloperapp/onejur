# @onejur/ai

The AI layer behind one interface (rule 3; docs/PLANO.md 4.7): `src/types.ts` (what any provider does),
`src/providers/anthropic.ts` (Claude over the Messages API, `@anthropic-ai/sdk` 1.18.0), `src/fake.ts` (the provider
in memory that answers from the schema, and a run store in memory with the database's rules), `src/schema.ts` (the
schema as the providers read it, and the first value that fits it), `src/errors.ts` (a provider's failure as a short
code), `src/run.ts` (one run: the hash of the input, the reservation, the call, the check of the answer, the end) and
the tests (`src/contract.test.ts`, `src/run.test.ts`). Run with `npm run test:adapters`, on
`node --experimental-strip-types`.

- **One executor.** Every model call goes through `runTask`, which asks its store to reserve the run, calls the
  provider the version names and hands the store what came of it. It never throws for what a model or a provider did:
  it answers `finished`, `replayed`, `refused`, `wait` or `failed` with a short code, never the provider's message,
  which may echo a client's document. The store is an interface: the run is never given a database client. In the app,
  `apps/web/src/infra/ai.ts` puts it over `worker.ai_reserve`, `worker.ai_version` and `worker.ai_finish`.
- **Two trips.** The reservation answers the run's id and the version's; the versions, immutable, stay in memory by id
  (`forgetVersions` for a test). The end records, prices and adds to the firm's day in one statement.
- **The content key.** The input's hash covers the input, the messages (attachments included) and the firm's stable
  prefix. A run of the same firm, task, version and hash that succeeded is the answer before any call: a new
  reservation never pays twice. Another firm's identical input is its own run (D29).
- **Made for the cache.** The version's instructions are the first cached prefix, the firm's stable content (its
  profile, a model, the library) the second, the variable input after both. The cache's reads and writes are reported
  and priced.
- **For the current models.** No sampling parameter, structured output by `output_config.format`, the effort the
  version names by `output_config.effort`, thinking never configured. An answer that may pass 4,096 tokens is read as
  a stream, with no second try. Usage is reported before any failure is read, so a call cut at its cap or refused is
  still charged.
- **Failures.** `provider_account` (the platform's key or credit: the database marks the provider down and the work
  waits, spending no attempt of a firm), `provider_unavailable` (another try may work), `provider_rejected` (it will
  not), `provider_blocked` (a refusal), `output_truncated`, `output_empty`, `output_invalid_json`, `output_incomplete`
  (a key the schema requires is missing), `provider_not_configured` (never another provider in its place),
  `provider_cannot_read_documents` and `provider_cannot_read_audio` (failed before the call).
- **The stand-in.** `FakeChatProvider` answers every task from its version's schema (`sampleOf`), so the output
  contract of every task in force is checked against it in CI; its runs are recorded under the model `fake`, which no
  price list charges. The app uses it only with `AI_FAKE_PROVIDER=1`, never in production (`infra/stand-in.ts`).
- **Gemini** is a name only while D26 is open: no provider is built, and a version that names it fails recorded as
  `provider_not_configured` outside the stand-in.
