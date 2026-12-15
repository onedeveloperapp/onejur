"use server";

// "Levar a carteira inteira" (parity TR-057, TB-060): its beginning on the record, through the day's domain command,
// which the database checks again (who decides, the second factor, never a visit, the day's limit). The pages are read
// by GET (/api/carteira), never by an action.
import { beginPortfolio, portfolioRefusalOf, type PortfolioBegun } from "../../../../../domains/trabalho/index.ts";

export async function beginPortfolioAction(): Promise<PortfolioBegun> {
  const done = await beginPortfolio({});
  return done.ok ? done.data : { ok: false, code: portfolioRefusalOf(done.code) };
}
