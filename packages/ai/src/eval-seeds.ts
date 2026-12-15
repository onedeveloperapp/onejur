// The versions of the tasks' instructions and the prices of the models, read from the database's seed files as text
// (packages/db/seeds/ai/versoes*.sql and packages/db/seeds/ref/settings.sql), so the evaluation of a task reads the
// very version the database would hold, with no database: the runner never connects to one (docs/PLANO.md 4.7).
import type { RunVersion } from "@onejur/ai/run";
import { isAiEffort } from "@onejur/ai/types";

/** A version as the seed writes it: what a run reads, and what says which one is in force. */
export interface SeedVersion extends RunVersion {
  /** The module whose text this is; null for the general text, the one every firm reads. */
  moduleKey: string | null;
  version: number;
  isActive: boolean;
  note: string;
}

type SqlValue = string | number | boolean | null;

/** Reads one SQL literal at `at`: a quoted string, a dollar-quoted string, a number, null, true or false. */
function literalAt(text: string, at: number): { value: SqlValue; end: number } {
  const rest = text.slice(at);
  if (rest.startsWith("'")) {
    let value = "";
    let i = at + 1;
    for (;;) {
      const quote = text.indexOf("'", i);
      if (quote < 0) throw new Error("seed_unterminated_string");
      value += text.slice(i, quote);
      if (text[quote + 1] === "'") {
        value += "'";
        i = quote + 2;
        continue;
      }
      return { value, end: quote + 1 };
    }
  }
  const dollar = /^\$([A-Za-z_]*)\$/u.exec(rest);
  if (dollar) {
    const tag = dollar[0];
    const start = at + tag.length;
    const close = text.indexOf(tag, start);
    if (close < 0) throw new Error("seed_unterminated_dollar_string");
    return { value: text.slice(start, close), end: close + tag.length };
  }
  const word = /^(null|true|false|-?\d+(?:\.\d+)?)/iu.exec(rest);
  if (!word) throw new Error(`seed_unreadable_value: ${rest.slice(0, 40)}`);
  const token = word[1]!.toLowerCase();
  const value = token === "null" ? null : token === "true" ? true : token === "false" ? false : Number(token);
  return { value, end: at + word[0].length };
}

const skipSpace = (text: string, at: number): number => {
  let i = at;
  while (i < text.length && /\s/u.test(text[i]!)) i += 1;
  return i;
};

/** The rows of a `values (...), (...)` list starting at `at`, each a list of literals (a `::type` cast is dropped). */
function rowsAt(text: string, at: number): SqlValue[][] {
  const rows: SqlValue[][] = [];
  let i = skipSpace(text, at);
  while (text[i] === "(") {
    const row: SqlValue[] = [];
    i = skipSpace(text, i + 1);
    for (;;) {
      const read = literalAt(text, i);
      row.push(read.value);
      i = read.end;
      const cast = /^::[a-z_[\]]+/iu.exec(text.slice(i));
      if (cast) i += cast[0].length;
      i = skipSpace(text, i);
      if (text[i] === ",") {
        i = skipSpace(text, i + 1);
        continue;
      }
      if (text[i] === ")") {
        i += 1;
        break;
      }
      throw new Error(`seed_unexpected: ${text.slice(i, i + 40)}`);
    }
    rows.push(row);
    i = skipSpace(text, i);
    if (text[i] !== ",") break;
    i = skipSpace(text, i + 1);
  }
  return rows;
}

const asText = (value: SqlValue, field: string): string => {
  if (typeof value !== "string") throw new Error(`seed_version_${field}_not_text`);
  return value;
};

/** Every `insert into ai.prompt_versions` row of a seed file's text. */
export function versionsFromSeedSql(sql: string): SeedVersion[] {
  const found: SeedVersion[] = [];
  const statement = /insert\s+into\s+ai\.prompt_versions\s*\(([^)]*)\)\s*values\s*/giu;
  for (let match = statement.exec(sql); match; match = statement.exec(sql)) {
    const columns = match[1]!.split(",").map((column) => column.trim());
    for (const row of rowsAt(sql, match.index + match[0].length)) {
      if (row.length !== columns.length) throw new Error("seed_version_columns");
      const cell = Object.fromEntries(columns.map((column, index) => [column, row[index] ?? null]));
      const effort = cell.effort ?? null;
      if (effort !== null && !isAiEffort(effort)) throw new Error("seed_version_effort");
      const provider = asText(cell.provider ?? null, "provider");
      if (provider !== "anthropic" && provider !== "gemini") throw new Error("seed_version_provider");
      const schema = JSON.parse(asText(cell.output_schema ?? null, "output_schema")) as unknown;
      if (!schema || typeof schema !== "object" || Array.isArray(schema)) throw new Error("seed_version_schema");
      found.push({
        id: asText(cell.id ?? null, "id"),
        task: asText(cell.task ?? null, "task"),
        moduleKey: cell.module_key === null || cell.module_key === undefined ? null : asText(cell.module_key, "module"),
        version: Number(cell.version),
        provider,
        model: asText(cell.model ?? null, "model"),
        effort,
        maxTokens: Number(cell.max_tokens),
        note: typeof cell.note === "string" ? cell.note : "",
        isActive: cell.is_active === true,
        systemPrompt: asText(cell.system_prompt ?? null, "system_prompt"),
        outputSchema: schema as Record<string, unknown>,
      });
    }
  }
  return found;
}

/**
 * Versions given as rows of ai.prompt_versions in JSON (a draft the console wrote and no seed holds yet), with the
 * table's own column names. Throws on a row that is not one.
 */
export function versionsFromRows(rows: unknown): SeedVersion[] {
  if (!Array.isArray(rows)) throw new Error("versions_file_not_a_list");
  return rows.map((row, index) => {
    const cell = (row ?? {}) as Record<string, unknown>;
    const text = (key: string): string => {
      const value = cell[key];
      if (typeof value !== "string" || value === "") throw new Error(`versions_file_row_${index + 1}_${key}`);
      return value;
    };
    const effort = cell.effort ?? null;
    if (effort !== null && !isAiEffort(effort)) throw new Error(`versions_file_row_${index + 1}_effort`);
    const provider = text("provider");
    if (provider !== "anthropic" && provider !== "gemini") throw new Error(`versions_file_row_${index + 1}_provider`);
    const schema =
      typeof cell.output_schema === "string" ? (JSON.parse(cell.output_schema) as unknown) : cell.output_schema;
    if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
      throw new Error(`versions_file_row_${index + 1}_output_schema`);
    }
    const maxTokens = Number(cell.max_tokens);
    if (!Number.isInteger(maxTokens) || maxTokens <= 0) throw new Error(`versions_file_row_${index + 1}_max_tokens`);
    return {
      id: text("id"),
      task: text("task"),
      moduleKey: typeof cell.module_key === "string" ? cell.module_key : null,
      version: Number(cell.version ?? 0),
      provider,
      model: text("model"),
      effort,
      maxTokens,
      note: typeof cell.note === "string" ? cell.note : "",
      isActive: cell.is_active === true,
      systemPrompt: text("system_prompt"),
      outputSchema: schema as Record<string, unknown>,
    };
  });
}

/**
 * The version of a task's general text (the one every firm reads) a run evaluates: `latest`, the highest number (a
 * version written and not yet in force included); `active`, the one in force; or a version's id, of the task.
 */
export function chooseVersion(versions: readonly SeedVersion[], task: string, which: string): SeedVersion | null {
  if (which !== "latest" && which !== "active") {
    return versions.find((version) => version.id === which && version.task === task) ?? null;
  }
  const general = versions.filter((version) => version.task === task && version.moduleKey === null);
  if (which === "active") return general.find((version) => version.isActive) ?? null;
  return general.reduce<SeedVersion | null>(
    (best, version) => (!best || version.version > best.version ? version : best),
    null,
  );
}

/** A model's price, dollars per million tokens, as ref.settings `ai_prices` holds it. */
export interface ModelPrice {
  in: number;
  out: number;
  cacheRead?: number;
  cacheWrite?: number;
  longContext?: { aboveTokensIn: number; in: number; out: number };
  changes?: ({ from: string } & Partial<Omit<ModelPrice, "changes" | "longContext">>)[];
}

export type PriceBook = Record<string, ModelPrice>;

/** The `ai_prices` setting of a seed file's text: the models' prices, or an empty book when the file has none. */
export function pricesFromSeedSql(sql: string): PriceBook {
  const match = /'ai_prices'\s*,\s*\$([A-Za-z_]*)\$([\s\S]*?)\$\1\$/u.exec(sql);
  if (!match) return {};
  const parsed = JSON.parse(match[2]!) as { models?: PriceBook };
  return parsed.models ?? {};
}

/**
 * What a call cost, in micros of a dollar, by the rule of private.ai_cost: the price in force on the day, the cache's
 * prices by Anthropic's rule where the book gives none, a dearer price above a long context. Null when the model has
 * no price: unknown, never free.
 */
export function costMicros(
  book: PriceBook,
  model: string,
  tokens: { in: number; out: number; cacheRead: number; cacheWrite: number },
  day: string,
): number | null {
  const base = book[model];
  if (!base) return null;
  const change = (base.changes ?? [])
    .filter((entry) => entry.from <= day)
    .sort((a, b) => (a.from < b.from ? 1 : -1))[0];
  const price = { ...base, ...(change ?? {}) };
  let inPrice = Number(price.in);
  let outPrice = Number(price.out);
  if (!Number.isFinite(inPrice) || !Number.isFinite(outPrice)) return null;
  let readPrice = price.cacheRead ?? inPrice * 0.1;
  let writePrice = price.cacheWrite ?? inPrice * 1.25;
  const long = base.longContext;
  if (long && tokens.in + tokens.cacheRead + tokens.cacheWrite > long.aboveTokensIn) {
    readPrice = (readPrice * long.in) / inPrice;
    writePrice = (writePrice * long.in) / inPrice;
    inPrice = long.in;
    outPrice = long.out;
  }
  return Math.round(
    tokens.in * inPrice + tokens.out * outPrice + tokens.cacheRead * readPrice + tokens.cacheWrite * writePrice,
  );
}
