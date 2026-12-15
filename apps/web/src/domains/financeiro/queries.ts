// What the books' base reads (docs/PLANO.md F10; FI-001 to FI-011, FI-077): the home, the registers, the people and
// their levels, and the entries a page at a time with the counts of every view. Each part of the books reads its own
// in a queries.<part>.ts of this folder.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type { AttentionRow } from "../plataforma/index.ts";
import {
  ENTRY_VIEWS,
  type BooksHome,
  type BooksPerson,
  type BooksRegisters,
  type EntryCounts,
  type EntryRow,
  type EntryView,
} from "./views/types.ts";

/** The books' home in one read (FI-077, FI-078): its numbers, accounts and latest entries, and what waits in the books. */
export async function readBooksHome(
  claims: Claims,
): Promise<{ viewer: Viewer; home: BooksHome | null; waiting: AttentionRow[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: BooksHome | null }[]>`select api.fin_home() as v`,
        tx<AttentionRow[]>`select * from api.my_attention() where kind like 'fin.%'`,
      ] as const,
  );
  return { viewer, home: results[0][0]?.v ?? null, waiting: results[1] };
}

/** The registers (categories, cost centers, accounts) and, to who configures, the people and their levels. */
export async function readBooksSettings(
  claims: Claims,
): Promise<{ viewer: Viewer; registers: BooksRegisters | null; people: BooksPerson[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: BooksRegisters | null }[]>`select api.fin_registers() as v`,
        tx<BooksPerson[]>`select * from api.fin_people()`,
      ] as const,
  );
  return { viewer, registers: results[0][0]?.v ?? null, people: results[1] };
}

/** The registers alone: what the panel of a new entry reads when it opens. */
export async function readBooksRegisters(
  claims: Claims,
): Promise<{ viewer: Viewer; registers: BooksRegisters | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: BooksRegisters | null }[]>`select api.fin_registers() as v`] as const,
  );
  return { viewer, registers: results[0][0]?.v ?? null };
}

export interface EntriesQuery {
  view: EntryView;
  query: string | null;
  page: number;
  size: number;
}

/** The entries of a view, a page at a time, with how many each view holds under the same search (FI-008). */
export async function readEntries(
  claims: Claims,
  q: EntriesQuery,
): Promise<{ viewer: Viewer; rows: EntryRow[]; counts: EntryCounts }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<EntryRow[]>`select * from api.fin_entries(${q.view}, ${q.query}, ${q.page}, ${q.size})`,
        tx<Record<EntryView, string>[]>`select * from api.fin_entry_counts(${q.query})`,
      ] as const,
  );
  const raw = results[1][0];
  const counts = Object.fromEntries(ENTRY_VIEWS.map((v) => [v, Number(raw?.[v] ?? 0)])) as EntryCounts;
  return { viewer, rows: results[0], counts };
}
