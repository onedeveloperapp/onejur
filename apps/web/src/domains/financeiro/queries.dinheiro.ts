// What the books' part "dinheiro" reads (docs/PLANO.md F10; FI-041 to FI-066): the clients' parts a page at a time with
// the counts of every view, a case's money tab read only when it opens, the settings card of the money's path and the
// fee terms, and where a client's paper is kept for their link to hand it over.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";
import {
  SHARE_VIEWS,
  type CaseMoney,
  type MoneySettings,
  type ShareCounts,
  type ShareRow,
  type ShareView,
} from "./views/dinheiro-types.ts";
import type { TestStatement } from "./views/dinheiro-ofx.ts";

export interface SharesQuery {
  view: ShareView;
  page: number;
  size: number;
}

/** The clients' parts of a view, a page at a time, with how many each view holds (FI-065). */
export async function readShares(
  claims: Claims,
  q: SharesQuery,
): Promise<{ viewer: Viewer; rows: ShareRow[]; counts: ShareCounts }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<ShareRow[]>`select * from api.fin_shares(${q.view}, null, ${q.page}, ${q.size})`,
        tx<Record<ShareView, string>[]>`select * from api.fin_share_counts()`,
      ] as const,
  );
  const raw = results[1][0];
  const counts = Object.fromEntries(SHARE_VIEWS.map((v) => [v, Number(raw?.[v] ?? 0)])) as ShareCounts;
  return { viewer, rows: results[0], counts };
}

/** A case's money tab (FI-052, FI-065): its costs, fees, splits, bills and path, and its clients' parts. */
export async function readCaseMoney(
  claims: Claims,
  caseId: string,
): Promise<{ viewer: Viewer; money: CaseMoney | null; shares: ShareRow[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: CaseMoney | null }[]>`select api.case_tab_dinheiro(${caseId}::uuid) as v`,
        tx<ShareRow[]>`select * from api.fin_shares('todas', ${caseId}::uuid, 1, 50)`,
      ] as const,
  );
  return { viewer, money: results[0][0]?.v ?? null, shares: results[1] };
}

/** The settings card of the clients' money and the fee terms (FI-041, FI-053). */
export async function readMoneySettings(claims: Claims): Promise<{ viewer: Viewer; settings: MoneySettings | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: MoneySettings | null }[]>`select api.fin_money_settings() as v`] as const,
  );
  return { viewer, settings: results[0][0]?.v ?? null };
}

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/u;

/** Where a paper issued to the client is kept, by their link's token (FI-064); null when it is not theirs. */
export async function readLinkPaperFile(
  token: string,
  paper: string,
): Promise<{ bucket: string; path: string; name: string } | null> {
  if (!TOKEN.test(token)) return null;
  return asServer(async (tx) => {
    const [row] = await tx<{ v: { bucket: string; path: string; name: string } | null }[]>`
      select api.link_paper_file(${token}, ${paper}::uuid) as v`;
    return row?.v ?? null;
  }).catch(() => null);
}

/** What the test court's bank shows of a test firm's test cases (FI-087), by the test court's link; null otherwise. */
export async function readTestStatement(token: string): Promise<TestStatement | null> {
  if (!TOKEN.test(token)) return null;
  return asServer(async (tx) => {
    const [row] = await tx<{ v: TestStatement | null }[]>`select test.court_statement(${token}) as v`;
    const v = row?.v;
    if (!v) return null;
    const n = (x: unknown) => Number(x ?? 0);
    return {
      firm: v.firm,
      releases: v.releases.map((r) => ({ ...r, cents: n(r.cents) })),
      transfers: v.transfers.map((s) => ({ ...s, cents: n(s.cents) })),
      bills: v.bills.map((b) => ({ ...b, cents: n(b.cents) })),
    };
  }).catch(() => null);
}
