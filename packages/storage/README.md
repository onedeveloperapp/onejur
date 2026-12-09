# @onejuri/storage

Object storage behind an interface (rule 3), in the mould of `@onejuri/email`: `src/types.ts` (what any store does),
`src/providers/supabase.ts` (Supabase Storage, the real one), `src/fake.ts` (in memory, deterministic) and
`src/contract.test.ts` (what both must do, Supabase on answers recorded from the project on 2026-12-09, measure 18 in
`docs/medidas-f0.md`). Run with `npm run test:adapters`, on `node --experimental-strip-types`.

- **The bytes never pass through the app.** A person's browser PUTs them to a signed upload address with no key
  (`putSigned`, `@onejuri/storage/put`, which needs no library of the provider), and opens them through a signed
  download address of a minute. The app signs; the worker reads, to measure, and removes.
- **Never replaced.** An upload address never overwrites a stored object, and a path that holds one is not signed
  again (`exists`): an address that leaks cannot change a kept file. It lives two hours (`UPLOAD_ADDRESS_SECONDS`,
  fixed by Supabase); whatever reserves a path outlives it.
- **Codes, never texts.** `not_found`, `exists`, `too_large`, `expired`, `invalid_path`, `refused` (the call itself was
  refused: a wrong key answers `NoSuchBucket`, which is never read as a missing object) and `unavailable` (no answer, or
  the provider failed: the same call may go again). Supabase answers its errors as HTTP 400 with the real state in the
  body's `statusCode` and `code`, which `codeOfAnswer` reads first.
- **No SDK.** The REST API with the project's secret key in the `apikey` header alone, the network given in, so the
  contract runs offline and the worker carries no library. Only `apps/web/src/infra/storage.ts` builds the provider,
  and only it reads `SUPABASE_SECRET_KEY`.
- **Later (F9):** the S3 bucket outside the vendor, for the nightly dump and the copy of the files, joins as a second
  provider of the same interface.
