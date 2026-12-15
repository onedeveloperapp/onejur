// What the copies' handlers are given (worker/copias.ts builds it from copias.env; the seam tests from fakes), and the
// shapes they share: the keys of the objects outside, the encryption to the copies' public keys, and the hash and size
// of what streams through.
import { createHash } from "node:crypto";
import { Transform, type Readable } from "node:stream";
import type { BackupStore, ObjectReader } from "@onejur/storage";
import type { Sql } from "postgres";
import { PermanentError } from "../../../infra/worker/types.ts";
import type { Programs, Running } from "./programs.ts";

/** A Postgres of the drill's own, started on a folder and destroyed with it. */
export interface DrillDatabase {
  /** The superuser's connection to it. */
  sql: Sql;
  /** The address pg_restore restores into (the superuser, the database). */
  env: Record<string, string>;
  stop(): Promise<void>;
}

export interface DrillCluster {
  start(folder: string, signal: AbortSignal): Promise<DrillDatabase>;
}

export interface CopiasEnv {
  programs: Programs;
  /** The bucket outside the vendor (the copies' own key). */
  store: () => BackupStore;
  /** The firms' files, through Storage's S3 key. */
  files: (bucket: string) => ObjectReader;
  /** The public keys every copy is encrypted to (BACKUP_PUBLIC_KEYS): the owner's disaster key and the drill's. */
  recipients: readonly string[];
  /** The drill's private key (BACKUP_DRILL_IDENTITY), which only the copies' process holds. */
  identity: string | null;
  /** The `postgres` login's address for pg_dump (DUMP_DATABASE_URL): a role of its own gets no use of `auth`. */
  dumpUrl: string | null;
  /** A folder on disk for what is already encrypted, and for a drill too large for memory. */
  workDir: string;
  /** A folder in memory (/dev/shm) for the drill's copy and its key. */
  memoryDir: string;
  cluster: DrillCluster;
  /** The project's metrics (SUPABASE_URL and SUPABASE_SECRET_KEY of copias.env), for ops.metrics_read; null without. */
  metrics: { url: string; key: string } | null;
  /** The fetch of the metrics; the tests give their own. */
  fetch?: typeof fetch;
  now?: () => Date;
}

/** An age recipient, as `age-keygen` writes its public half. */
export const RECIPIENT = /^age1[02-9ac-hj-np-z]{58}$/u;
/** The drill's private key, as `age-keygen` writes it. */
export const IDENTITY = /^AGE-SECRET-KEY-1[02-9AC-HJ-NP-Z]{58}$/u;

/** The public keys of BACKUP_PUBLIC_KEYS: at least two different ones, or no copy is made (D46). */
export function recipientsOf(value: string | undefined): string[] {
  const keys = [...new Set((value ?? "").split(/[\s,]+/u).filter(Boolean))];
  return keys.every((key) => RECIPIENT.test(key)) ? keys : [];
}

export function requireRecipients(env: CopiasEnv): readonly string[] {
  if (env.recipients.length < 2) throw new PermanentError("recipients_missing");
  return env.recipients;
}

/** An instant as the objects' keys write it, sortable as text: 20991231T030000123Z. */
export function stampOf(at: Date): string {
  return at
    .toISOString()
    .replace(/[-:]/gu, "")
    .replace(/\.(\d{3})Z$/u, "$1Z");
}

export const DUMP_PREFIX = "despejos/";
export const FILES_PREFIX = "arquivos/";
export const ERASURES_PREFIX = "apagamentos/";

export const dumpKey = (at: Date, run: string): string => `${DUMP_PREFIX}${stampOf(at)}-${run}.dump.age`;
export const fileKey = (bucket: string, path: string): string => `${FILES_PREFIX}${bucket}/${path}.age`;
export const erasureKey = (at: Date, id: string): string => `${ERASURES_PREFIX}${stampOf(at)}-${id}.json`;

/** age, encrypting what it reads to every recipient (`-r` each): only the owner's key or the drill's opens it. */
export function encryptor(env: CopiasEnv): Running {
  return env.programs.age(
    requireRecipients(env).flatMap((key) => ["-r", key]),
    { input: true },
  );
}

/** A pass-through that measures what streams: its size and SHA-256 once it ended. */
export function measuring(): { stream: Transform; result: () => { bytes: number; sha256: string } } {
  const hash = createHash("sha256");
  let bytes = 0;
  const stream = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      hash.update(chunk);
      bytes += chunk.length;
      done(null, chunk);
    },
  });
  let digest: string | null = null;
  return {
    stream,
    result: () => {
      digest ??= hash.digest("hex");
      return { bytes, sha256: digest };
    },
  };
}

/** Everything a stream gives, for a small one (a file of a firm, under the bucket's limit). */
export async function collect(stream: Readable): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Uint8Array));
  return new Uint8Array(Buffer.concat(chunks));
}
