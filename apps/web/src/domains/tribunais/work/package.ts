// The filing package of a lawsuit, built by the worker (parity TB-072): the sources the database names (the issued
// petition, the claimants' signed powers of attorney and their accepted documents), a photo made a PDF, ordered and
// named by the package's rule (@onejur/courts/filing), a PDF cut at page boundaries under the system's limit
// (@onejur/documents/pdf-split), each file stored and measured; what the system will not take kept as a problem. Then
// the one rule of what holds a package (@onejur/rules/protocolo) reads it. Ids and codes only reach a log.
import { partName, planFiling, type FilingProblem, type FilingSource } from "@onejur/courts/filing";
import { measureFile } from "@onejur/documents/measure";
import { imageAsPdf, splitPdfBySize } from "@onejur/documents/pdf-split";
import { FILING_HOLD_RULE, holdOf, type HoldInput } from "@onejur/rules/protocolo";
import type { TransactionSql } from "postgres";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import type { Handler } from "../../../infra/worker/types.ts";

type FileMeasure = Awaited<ReturnType<typeof measureFile>>;

interface Source {
  key: string;
  kind: string;
  label: string;
  person: string | null;
  file_id: string;
  bucket: string;
  path: string;
  mime: string;
  bytes: number;
  pages: number | null;
}

interface BuildTarget {
  org_id: string;
  case_number: number;
  system: string | null;
  max_file_bytes: number | null;
  max_petition_bytes: number | null;
  name_max: number;
  built_for: string;
  sources: Source[];
}

/** What each kind of the case's documents is called in a package. */
const LABELS: Readonly<Record<string, string>> = {
  identity: "Documento de identidade",
  address_proof: "Comprovante de endereço",
  income_proof: "Comprovante de renda",
  contract: "Contrato",
  evidence: "Prova",
  receipt: "Comprovante de pagamento",
  other: "Documento",
};

interface Part {
  key: string;
  kind: string;
  label: string;
  name: string;
  part: number;
  parts: number;
  bytes: Uint8Array;
}

export const buildHandler: Handler = async ({ job, sql, signal, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: BuildTarget | null }[]>`select worker.package_build_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const done =
    (
      items: unknown[],
      problems: FilingProblem[],
      measured: { file: string; m: FileMeasure }[],
      failure: string | null,
    ) =>
    async (tx: TransactionSql) => {
      for (const { file, m } of measured) {
        await tx`select worker.file_measured(${file}::uuid, ${m.sha256}, ${m.bytes}, ${m.detectedMime}, ${m.pages})`;
      }
      const [saved] = await tx<{ s: string }[]>`
        select worker.package_built(${id}::uuid, ${tx.json(items as never)}::jsonb, ${tx.json(problems as never)}::jsonb,
          ${t.built_for}, ${failure}) as s`;
      log("package_built", { package: id, outcome: saved?.s, files: items.length, problems: problems.length, failure });
    };
  if (!t.sources.some((s) => s.kind === "petition")) return done([], [], [], "no_petition");

  // Each source read; a photo made a PDF page, so the system takes it.
  const bytesOf = new Map<string, Uint8Array>();
  const prepared: FilingSource[] = [];
  for (const source of t.sources) {
    const read = await objectReader(source.bucket).read(source.path, signal);
    if (!read.ok) throw storeFailure(read.code);
    let bytes = read.bytes;
    let mime = source.mime;
    let pages = source.pages;
    if (mime === "image/jpeg" || mime === "image/png") {
      bytes = await imageAsPdf(bytes, mime);
      mime = "application/pdf";
      pages = 1;
    } else if (mime === "application/pdf" && pages === null) {
      pages = (await measureFile(bytes)).pages;
    }
    bytesOf.set(source.key, bytes);
    prepared.push({
      key: source.key,
      kind: source.kind,
      label: LABELS[source.label] ?? source.label,
      person: source.person,
      mime,
      bytes: bytes.byteLength,
      pages,
    });
  }
  const plan = planFiling(prepared, {
    maxFileBytes: t.max_file_bytes,
    maxPetitionBytes: t.max_petition_bytes,
    nameMaxLength: t.name_max,
  });
  const problems = [...plan.problems];

  // Each item whole, or cut under the system's limit; a page alone above it is a problem a cut cannot solve.
  const parts: Part[] = [];
  for (const item of plan.items) {
    const source = prepared.find((s) => s.key === item.key);
    const bytes = bytesOf.get(item.key);
    if (!source || !bytes) continue;
    const pieces =
      t.max_file_bytes && bytes.byteLength > t.max_file_bytes
        ? await splitPdfBySize(bytes, t.max_file_bytes)
        : { parts: [bytes], oversized: [] };
    if (pieces.oversized.length > 0) {
      problems.push({ key: item.key, code: "page_too_large" });
      continue;
    }
    pieces.parts.forEach((part, index) => {
      parts.push({
        key: item.key,
        kind: item.kind,
        label: source.label,
        name: partName(item.stem, index + 1, pieces.parts.length),
        part: index + 1,
        parts: pieces.parts.length,
        bytes: part,
      });
    });
  }

  // Each part stored, its place reserved first.
  const items: unknown[] = [];
  const measured: { file: string; m: FileMeasure }[] = [];
  for (const part of parts) {
    const [place] = await sql<{ file_id: string; path: string }[]>`
      select * from worker.package_reserve(${id}::uuid, ${part.bytes.byteLength}, ${part.name})`;
    if (!place) return;
    const wrote = await objectReader().write(place.path, part.bytes, "application/pdf", signal);
    if (!wrote.ok) throw storeFailure(wrote.code);
    measured.push({ file: place.file_id, m: await measureFile(part.bytes) });
    items.push({
      key: part.key,
      kind: part.kind,
      label: part.label,
      name: part.name,
      part: part.part,
      parts: part.parts,
      file_id: place.file_id,
      bytes: part.bytes.byteLength,
    });
  }
  // A problem names the file in a person's words: what it is and whose.
  const named = problems.map((problem) => {
    const source = prepared.find((s) => s.key === problem.key);
    return { ...problem, label: source ? [source.label, source.person].filter(Boolean).join(" de ") : "" };
  });
  return done(items, named, measured, null);
};

export const checkHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ f: HoldInput | null }[]>`select worker.package_facts(${id}::uuid) as f`;
  const facts = row?.f;
  if (!facts) return;
  const holds = holdOf(facts);
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.package_holds_saved(${id}::uuid, ${holds}::text[], ${FILING_HOLD_RULE}) as s`;
    log("package_checked", { package: id, outcome: saved?.s, holds });
  };
};
