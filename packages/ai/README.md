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
- **The evaluation sets** (docs/PLANO.md 4.7 and 4.8, "Avaliações de IA"): `evals/<task>.json`, kept here with the
  executor, a small set of invented cases per task the app calls (3 to 8), each with the input as the product's code
  builds it (`builtBy` names that code), the checks its answer must pass and a right answer written by hand
  (`reference`). `src/eval.ts` runs them through `runTask` over a store in memory: the version's instructions, model,
  effort, cap and schema, read from the database's seeds as text (`src/eval-seeds.ts`), never from a database; an
  invented document is a PDF drawn from its lines (`src/eval-pdf.ts`). Every answer is held to its schema as written
  (the limits the provider is not given included) and to its case's facts: an exact value where the answer is
  determined, required and forbidden words, the order of the facts, no date, amount, CPF or lawsuit number the input
  does not carry. No model judges another. The cap is never passed: before each call the most it could cost is
  counted (the instructions as a write of the cache, all the input, the whole output cap) at the prices of
  `ref.settings` (`ai_prices`). `npm run avaliar -- [--task <key>[,<key>]] [--version latest|active|<id>]
[--limit-usd <dollars>] [--out <report.json>] [--versions-file <rows.json>]` prints a table per task and exits 0 when
  every case ran and passed, 1 when one failed, 2 when it refused to start, 3 when a case did not run. With
  `ANTHROPIC_API_KEY` the cap must be given; with `AI_FAKE_PROVIDER=1` or no key the stand-in answers each case's
  reference, so a set checks itself (`src/evals.test.ts`, which also holds the sets to invented people and lawsuits
  and names every task with no set, with the reason). It never publishes a version: whether one goes in force is a
  person's decision, read from the report. The manual CI job `avaliar` runs it with the development key (U7).
- **Gemini** is a name only while D26 is open: no provider is built, and a version that names it fails recorded as
  `provider_not_configured` outside the stand-in.
