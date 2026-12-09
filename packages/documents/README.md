# @onejuri/documents

The firm's files as bytes, pure and tested, no vendor: what a file is by its first bytes (`detect`), and its measure
(`measure`: the SHA-256, the size, the type the bytes say and the pages of a PDF, through `pdf-lib`). The worker runs
the measure on every upload before the database keeps or rejects the file (`docs.file_measure`), so a page renamed to
`.pdf` is rejected as what it is. Run with `npm run test:adapters`.

- Only the types the platform works with are named; anything else is null, and a null type is never kept. Each
  purpose of a file lists what it takes (`ref.file_purposes`).
- A PDF that cannot be read (damaged, or protected even when it opens without a password) is still a PDF, with no
  pages: what uses it decides what to do with one.
- Ported from the old system's `packages/documents` (read-only reference). Normalizing, the quality of a photo, the
  issued documents with their code and mark, the `.p7s` and the PDFs of text join with the phase that uses them.
