// Every read of the platform's domain (docs/PLANO.md 5.1): the marks that make a screen live and what waits on the
// person, each in the one transaction of read(), with my_viewer.
import { read, type Claims, type Viewer } from "../../infra/db.ts";

export interface Marks {
  /** The firm's counters by subject, which the live island compares. */
  firm: Record<string, number>;
  /** The platform's revision of its reference data. */
  platform: number;
  /** True when the worker has not beaten for a while: Onejuri's own work may take longer. */
  worker_late: boolean;
}

/** The marks of the firm, and of one case when it is asked (a UUID; anything else reads none). */
export async function readMarks(
  claims: Claims,
  caseId: string | null = null,
): Promise<{ viewer: Viewer; marks: Marks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ marks: Marks }[]>`select live.my_marks(${caseId}) as marks`] as const,
  );
  return { viewer, marks: results[0][0]?.marks ?? null };
}

/** The kit's page: the marks and the open lines of attention, in one transaction. */
export async function readKit(
  claims: Claims,
): Promise<{ viewer: Viewer; marks: Marks | null; attention: { kind: string; subject_id: string }[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ marks: Marks }[]>`select live.my_marks() as marks`,
        tx<{ kind: string; subject_id: string }[]>`select kind, subject_id from api.my_attention()`,
      ] as const,
  );
  return { viewer, marks: results[0][0]?.marks ?? null, attention: [...results[1]] };
}
