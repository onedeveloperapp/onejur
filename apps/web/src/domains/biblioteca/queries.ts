// What the firm's library reads (parity IA-051, IA-054; docs/PLANO.md F5), in one read: the firm's verified sources,
// live and retired, with who checked each and when; the platform's, general first (a module's only once a person
// chose that module and the firm has it); and whether the reader may write (a sócio or an advogado).
import { read, type Claims, type Viewer } from "../../infra/db.ts";

export interface LibrarySource {
  id: string | null;
  key: string;
  kind: string;
  citation: string;
  title: string;
  quote: string | null;
  quote_before: string | null;
  source_url: string;
  note: string | null;
  in_force_from: string | null;
  verified_at: string;
  verified_by: string | null;
  retired_at: string | null;
  retired_reason: string | null;
  platform: boolean;
}

export interface LibraryView {
  can_write: boolean;
  sources: LibrarySource[];
}

export async function readLibrary(
  claims: Claims,
  module: string | null,
): Promise<{ viewer: Viewer; library: LibraryView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: LibraryView | null }[]>`select api.library_sources(${module}) as v`] as const,
  );
  return { viewer, library: results[0][0]?.v ?? null };
}
