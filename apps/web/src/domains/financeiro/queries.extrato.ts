// What the books' part "extrato" reads (docs/PLANO.md F10; FI-022): the latest statements and the lines of a view, a
// page at a time with every view's count, in one transaction; and what the panel "Decidir" reads when it opens.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type { BooksRegisters } from "./views/types.ts";
import type { LineCandidates, LineCounts, LineRow, LineView, StatementRow } from "./views/extrato-types.ts";

export interface LinesQuery {
  view: LineView;
  account: string | null;
  page: number;
  size: number;
}

/** The conciliation's page: the statements, the lines of a view with the counts, and the registers its forms offer. */
export async function readConciliation(
  claims: Claims,
  q: LinesQuery,
): Promise<{
  viewer: Viewer;
  statements: StatementRow[];
  lines: LineRow[];
  counts: LineCounts;
  registers: BooksRegisters | null;
}> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<StatementRow[]>`select * from api.fin_statements()`,
        tx<LineRow[]>`select * from api.fin_lines(${q.view}, ${q.account}::uuid, ${q.page}, ${q.size})`,
        tx<
          { esperam: string; by_one: string; todas: string; working: string }[]
        >`select * from api.fin_line_counts(${q.account}::uuid)`,
        tx<{ v: BooksRegisters | null }[]>`select api.fin_registers() as v`,
      ] as const,
  );
  const raw = results[2][0];
  return {
    viewer,
    statements: results[0],
    lines: results[1],
    counts: {
      esperam: Number(raw?.esperam ?? 0),
      onejur: Number(raw?.by_one ?? 0),
      todas: Number(raw?.todas ?? 0),
      working: Number(raw?.working ?? 0),
    },
    registers: results[3][0]?.v ?? null,
  };
}

/** What the panel "Decidir" reads of a line when it opens, with the registers its form offers. */
export async function readLineCandidates(
  claims: Claims,
  line: string,
): Promise<{ viewer: Viewer; candidates: LineCandidates | null; registers: BooksRegisters | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: LineCandidates | null }[]>`select api.fin_line_candidates(${line}::uuid) as v`,
        tx<{ v: BooksRegisters | null }[]>`select api.fin_registers() as v`,
      ] as const,
  );
  return { viewer, candidates: results[0][0]?.v ?? null, registers: results[1][0]?.v ?? null };
}
