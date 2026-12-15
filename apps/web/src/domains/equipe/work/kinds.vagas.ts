// The kinds of work of the team's part "vagas" (docs/PLANO.md 4.5, F11; parity TR-069, TR-072). Data only: joined by
// kinds.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The reading of a résumé against the vacancy's criteria, without its picture (TR-069; vaga.curriculo.leitura; the
    // old sweep resume-readings, nº 83): due in minutes. Enqueued by the candidacy on the public page, by a candidate
    // added with a résumé, by one from the talent bank and by the résumé copied from a conversation (E); the hourly net
    // asks again a candidate whose reading waits with no job. A file still being measured waits a few seconds. Keyed by
    // the candidate.
    kind: "work.resume_read",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_resume_read",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The résumé a candidate sent in the WhatsApp conversation, copied into a file of the hiring and joined to their
    // card by its hash (TR-072): enqueued by the attendance's call when the file arrives and by the candidacy from the
    // conversation (E); the hourly net asks again a candidate of a conversation that brought one. Keyed by the candidate.
    kind: "work.resume_from_conversation",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_resume_from_conversation",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [30, 300],
  },
];
