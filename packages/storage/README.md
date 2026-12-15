# @onejur/storage

Object storage behind an interface (rule 3), in the mould of `@onejur/email`: `src/types.ts` (what any store does),
`src/providers/supabase.ts` (Supabase Storage over REST, the app's), `src/providers/s3.ts` (any S3 endpoint over
SigV4, the worker's), `src/fake.ts` (in memory, deterministic) and `src/contract.test.ts` (what each must do: Supabase
on answers recorded from the project on 2026-12-09, measure 18 in `docs/medidas-f0.md`; SigV4 on AWS's published
examples). Run with `npm run test:adapters`, on `node --experimental-strip-types`.

- **The bytes never pass through the app.** A person's browser PUTs them to a signed upload address with no key
  (`putSigned`, `@onejur/storage/put`, which needs no library of the provider), and opens them through a signed
  download address of a minute. The app signs; the worker reads, to measure, and removes.
- **Never replaced.** An upload address never overwrites a stored object, and a path that holds one is not signed
  again (`exists`): an address that leaks cannot change a kept file. It lives two hours (`UPLOAD_ADDRESS_SECONDS`,
  fixed by Supabase); whatever reserves a path outlives it.
- **Codes, never texts.** `not_found`, `exists`, `too_large`, `expired`, `invalid_path`, `refused` (the call itself was
  refused: a wrong key answers `NoSuchBucket`, which is never read as a missing object) and `unavailable` (no answer, or
  the provider failed: the same call may go again). Supabase answers its errors as HTTP 400 with the real state in the
  body's `statusCode` and `code`, which `codeOfAnswer` reads first.
- **Two sides, the least key each.** `ObjectStore` signs the addresses a browser uses and is the app's, with the
  project's secret key in the `apikey` header alone. `ObjectReader` only reads and removes and is the worker's, over the
  S3 protocol with Storage's S3 access key, which reaches the files and nothing else: the worker never holds the
  secret key. A HEAD answers 404 with no body for a missing bucket as for a missing file, so the S3 reader asks a GET
  of one byte for the code; Supabase answers that GET NoSuchKey in a missing bucket too, so a missing file is
  believed only after HeadBucket found the bucket (once per reader).
- **No SDK.** The REST calls and SigV4 by hand, the network given in, so the contract runs offline and the worker
  carries no library. Only `apps/web/src/infra/storage.ts` builds the providers and reads their keys.
- **Recorded:** Supabase's own S3 answers to what is not there, recorded on 2026-12-10 by
  `scripts/medidas/s3-respostas.mjs`, are in the contract.
- **The bucket outside the vendor** (F9; docs/PLANO.md 4.8, D46): `BackupStore` is what the copies' process does there
  (`S3BackupStore`, the same S3 provider): a PutObject streamed from a file and signed by the hash it measured (a dump
  too large to hold in memory, up to 5 GB), ListObjectsV2 read page by page, a GetObject read as it comes, and the
  presigned GetObject (`presign` in `sigv4.ts`, proved on S3's documented example) that opens one copy for an hour with
  no key; the app holds only a key that reads, to sign it. Never Cloudflare's endpoint: `apps/web/src/infra/storage.ts`
  refuses one. The store in memory keeps the same contract.
