// What a citation a lawyer types becomes in the library (parity IA-051): read by the same reader that reads the pieces
// (@onejur/knowledge), it must be exactly one source with nothing missing (no article without its norm, no súmula of
// nobody, no decree without its year), of a kind the library keeps. Its key and its words are the reader's, so an
// entry and the citations of a piece always meet. Pure.
import {
  canonicalCitation,
  citationGap,
  extractCitations,
  LIBRARY_KINDS,
  type SourceRef,
} from "@onejur/knowledge/citations";

export type SourceReading =
  | { ok: true; ref: SourceRef; key: string; citation: string }
  | {
      ok: false;
      code:
        | "citation_none"
        | "citation_many"
        | "citation_no_norm"
        | "citation_no_issuer"
        | "citation_no_year"
        | "citation_unreadable";
    };

export function readSource(text: string): SourceReading {
  const found = extractCitations(text.trim());
  const keys = new Set(found.map((c) => c.key));
  if (found.length === 0) return { ok: false, code: "citation_none" };
  if (keys.size > 1) return { ok: false, code: "citation_many" };
  const first = found[0]!;
  const gap = citationGap(first);
  if (gap) return { ok: false, code: `citation_${gap}` };
  if (!(LIBRARY_KINDS as readonly string[]).includes(first.kind)) return { ok: false, code: "citation_unreadable" };
  const ref: SourceRef = { kind: first.kind, issuer: first.issuer, number: first.number, article: first.article };
  return { ok: true, ref, key: first.key, citation: canonicalCitation(ref) };
}
