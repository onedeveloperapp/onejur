// The documents' kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The bytes reached a reserved path and a person waits: measure them (hash, size, type, pages) and keep or reject
    // the file. Keyed by the file. Reading 30 MB from Storage and a PDF's pages fit well inside the lease.
    kind: "docs.file_measure",
    lane: "core",
    trigger: "E",
    leaseSeconds: 120,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A reservation's time ended (I: docs.files.reserved_until, written with the reservation): forget it and remove
    // whatever bytes reached it. Keyed by the file.
    kind: "docs.expire_reservation",
    lane: "maintenance",
    trigger: "I",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // A kept file of a purpose that takes files back, its hours after the reservation (I): when nothing names it, its
    // row goes and then its bytes. Keyed by the file.
    kind: "docs.take_back_upload",
    lane: "maintenance",
    trigger: "I",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
];
