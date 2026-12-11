/** What the worker records of a file before keeping it (docs/paridade/casos-documentos.md, CA-055). */
export interface FileMeasure {
  /** SHA-256 of the bytes, in hex. */
  sha256: string;
  bytes: number;
  /** The type the bytes say they are (their first bytes), never the declared one. Null when unknown. */
  detectedMime: string | null;
  /** The pages of a PDF that could be read; null for anything else. */
  pages: number | null;
  /** The size of a PNG in pixels, read from its header; null for anything else or one that cannot be read. */
  width: number | null;
  height: number | null;
}
