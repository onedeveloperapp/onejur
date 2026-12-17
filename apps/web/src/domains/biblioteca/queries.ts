// What the firm's library reads (parity IA-051, IA-053, IA-054; docs/PLANO.md F5), in one read: the firm's verified
// sources, live and retired, with who checked each and when, and its models, without their texts; the platform's,
// general first (a module's only once a person chose that module and the firm has it); and whether the reader may
// write (a sócio or an advogado). A model's text is read on its own page.
import type { ImportProposal, ModelCheck } from "@onejur/rules/modelo-de-documento";
import { operatorRead, read, type Claims, type Viewer } from "../../infra/db.ts";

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
  chosen: string | null,
): Promise<{
  viewer: Viewer;
  library: LibraryView | null;
  models: ModelsView | null;
  imports: ModelImport[] | null;
}> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: LibraryView | null }[]>`select api.library_sources(${chosen}) as v`,
        tx<{ v: ModelsView | null }[]>`select api.library_models(${chosen}) as v`,
        tx<{ v: ModelImport[] | null }[]>`select api.model_imports(${chosen}) as v`,
      ] as const,
  );
  return {
    viewer,
    library: results[0][0]?.v ?? null,
    models: results[1][0]?.v ?? null,
    imports: results[2][0]?.v ?? null,
  };
}

/** A request for a model made of a document (IA-055), as the panel shows it. */
export interface ModelImport {
  id: string;
  status: "reading" | "marking" | "asking" | "ready" | "saved" | "refused" | "failed";
  source: "docx" | "pdf";
  expected: string | null;
  module_key: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
  requested_by: string | null;
  round: number;
  questions: { question: string; why: string }[] | null;
  refusal: { code: string; found: string; what: string; missing: string[] } | null;
  failure: string | null;
  held: string | null;
  paragraphs: string[] | null;
  proposal: ImportProposal | null;
  body: string | null;
  checks: ModelCheck[] | null;
  model_id: string | null;
  model_name: string | null;
  saved_alone: boolean | null;
  /** Since when the platform's AI has been out while the request waits on it; null while it works. */
  platform_wait_since: string | null;
}

/** A model of the firm's, as the library lists it (without its text). */
export interface FirmModel {
  id: string;
  name: string;
  document: string;
  proceeding_kind: string | null;
  piece_kind: string | null;
  piece_kind_name: string | null;
  area_id: string | null;
  area_name: string | null;
  module_key: string | null;
  problem: string | null;
  is_default: boolean;
  prepared: boolean;
  from_platform: boolean;
  updated_at: string;
  updated_by: string | null;
  chars: number;
}

/** A model of the platform, as the library lists it (without its text). */
export interface PlatformModel {
  id: string;
  name: string;
  document: string;
  proceeding_kind: string | null;
  piece_kind: string | null;
  piece_kind_name: string | null;
  module_key: string | null;
  provisional: boolean;
  is_default: boolean;
  chars: number;
}

export interface ModelsView {
  can_write: boolean;
  max: number;
  /** The module the person chose, when the firm has it; null in the general view. */
  module: string | null;
  module_name: string | null;
  /** The modules the firm has, which the "Área" filter offers; none for a firm with no module. */
  modules: { key: string; name: string }[];
  firm: FirmModel[];
  platform: PlatformModel[];
  piece_kinds: { key: string; name: string }[];
  areas: { id: string; name: string }[];
}

/** One model with its text: the firm's own or a platform's the firm may read. */
export interface ModelText {
  id: string;
  platform: boolean;
  name: string;
  document: string;
  proceeding_kind: string | null;
  piece_kind: string | null;
  area_id: string | null;
  module_key: string | null;
  problem: string | null;
  is_default: boolean;
  prepared: boolean;
  provisional: boolean;
  from_platform: string | null;
  body: string;
  updated_at: string;
  updated_by: string | null;
}

/** A model with its text and what its form offers, in one read; model is null when it is not the firm's to read. */
export async function readModel(
  claims: Claims,
  id: string | null,
  chosen: string | null,
): Promise<{ viewer: Viewer; model: ModelText | null; models: ModelsView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: ModelText | null }[]>`select api.library_model(${id}::uuid) as v`,
        tx<{ v: ModelsView | null }[]>`select api.library_models(${chosen}) as v`,
      ] as const,
  );
  return { viewer, model: results[0][0]?.v ?? null, models: results[1][0]?.v ?? null };
}

/** The platform's content as the operator's console reads it (IA-054). */
export interface PlatformContent {
  models: (PlatformModel & {
    body: string;
    instructions: string | null;
    position: number;
    updated_at: string;
    retired_at: string | null;
  })[];
  sources: (Omit<LibrarySource, "id" | "verified_by" | "platform"> & { module_key: string | null })[];
  modules: { key: string; name: string }[];
  piece_kinds: { key: string; name: string }[];
}

export async function readPlatformContent(
  claims: Claims,
): Promise<{ viewer: Viewer; content: PlatformContent | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ v: PlatformContent | null }[]>`select admin.platform_content() as v`] as const,
  );
  return { viewer, content: results[0][0]?.v ?? null };
}
