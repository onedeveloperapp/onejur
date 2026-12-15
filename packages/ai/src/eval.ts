// The evaluation of the tasks' instructions (docs/PLANO.md 4.7, 4.8 "Avaliações de IA"): a small set of invented
// cases per task, kept with the AI layer (packages/ai/evals/<task>.json), each run through the very executor the
// product uses (runTask: the version's instructions, model, effort, output cap and schema) over a store in memory, so
// nothing reaches a database and no version is published: whether a version goes in force is decided by a person
// reading the report. Every answer is checked against the version's schema as written, and against the facts that
// matter for the case (an exact value where the answer is determined, required and forbidden words otherwise, the
// order of the facts, no date, amount, CPF or lawsuit number the input does not carry). No model judges another.
// The spending cap is never passed: before each call the most it could cost is counted (all the input at the price
// of writing the cache, all the output cap), and the run stops before a call that could pass it.
import { pdfFromLines, pdfPages } from "@onejur/ai/eval-pdf";
import { costMicros, type PriceBook } from "@onejur/ai/eval-seeds";
import {
  canonicalJson,
  type Finished,
  type FinishInput,
  type Reserved,
  type ReserveInput,
  runTask,
  type RunStore,
  type RunVersion,
} from "@onejur/ai/run";
import type { AiProviderName, ChatAttachment, ChatMessage, ChatProvider, ChatUsage } from "@onejur/ai/types";

// ---------------------------------------------------------------------------------------------------------------
// The sets

/** A file the case sends: given as base64, or an invented PDF drawn from its pages of lines. */
export interface EvalAttachment {
  kind: ChatAttachment["kind"];
  mime: string;
  dataBase64?: string;
  /** The pages of an invented PDF, each a list of lines (mime application/pdf). */
  pdf?: string[][];
}

export interface EvalMessage {
  role: ChatMessage["role"];
  content: string;
  attachments?: EvalAttachment[];
}

/**
 * One fact the answer must hold, at a path of the answer: `$` is the whole answer, `a.b` a property, `a[0]` an item,
 * `a[-1]` the last, `a[*]` every item (each must pass). Exactly one test per check.
 */
export interface EvalCheck {
  path: string;
  /** Why the fact matters, in a sentence a person reads in the report. */
  why?: string;
  /** The value, exactly. */
  equals?: unknown;
  /** One of these values, exactly. */
  oneOf?: unknown[];
  /** Every word is in the value's text (case and accents ignored). */
  includes?: string[];
  /** At least one word is in the value's text. */
  includesAny?: string[];
  /** No word is in the value's text. */
  excludes?: string[];
  /** The value's text matches this expression (case ignored). */
  matches?: string;
  /** How many items an array has (or characters a string). */
  count?: { min?: number; max?: number };
  /** The number is within these bounds. */
  between?: { min?: number; max?: number };
  /** Empty (missing, null, "", [] or {}) when true; something when false. */
  empty?: boolean;
  /** Each word is found in an item of the array (a line of a text), in this order (an item may hold more than one). */
  order?: string[];
  /** Every value of these kinds in the answer's text is one the case's input carries: nothing invented. */
  grounded?: GroundKind[];
}

export type GroundKind = "dates" | "money" | "cpf" | "cnj";

const TESTS = [
  "equals",
  "oneOf",
  "includes",
  "includesAny",
  "excludes",
  "matches",
  "count",
  "between",
  "empty",
  "order",
  "grounded",
] as const;

export interface EvalCase {
  /** What the case is, in a few words of Portuguese. */
  name: string;
  /** The run's input as the product's code passes it (hashed; the model reads it when no messages are given). */
  input: unknown;
  /** What the model reads, as the product's code builds it, when the input is not it. */
  messages?: EvalMessage[];
  /** The firm's stable content, where the product sends it. */
  firmPrefix?: string;
  checks: EvalCheck[];
  /** A right answer, written by hand: what the stand-in answers, so the set checks itself. */
  reference: Record<string, unknown>;
  /** Which code of the product builds this input, for whoever writes the set again when it changes. */
  builtBy?: string;
}

export interface EvalSet {
  task: string;
  /** What the set covers and why these cases. */
  about: string;
  cases: EvalCase[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What is wrong with a set's shape (an empty list when nothing is). */
export function setProblems(set: unknown, file = "set"): string[] {
  const problems: string[] = [];
  if (!isObject(set)) return [`${file}: not an object`];
  if (typeof set.task !== "string" || !/^[a-z_]+(\.[a-z_]+)+$/u.test(set.task)) problems.push(`${file}: task`);
  if (typeof set.about !== "string" || set.about.trim() === "") problems.push(`${file}: about`);
  if (!Array.isArray(set.cases) || set.cases.length < 3 || set.cases.length > 8) {
    problems.push(`${file}: 3 to 8 cases`);
    return problems;
  }
  const names = new Set<string>();
  for (const [index, item] of set.cases.entries()) {
    const where = `${file} case ${index + 1}`;
    if (!isObject(item)) {
      problems.push(`${where}: not an object`);
      continue;
    }
    if (typeof item.name !== "string" || !item.name.trim()) problems.push(`${where}: name`);
    else if (names.has(item.name)) problems.push(`${where}: name repeated`);
    else names.add(item.name);
    if (!("input" in item)) problems.push(`${where}: input`);
    if (!isObject(item.reference)) problems.push(`${where}: reference`);
    if (item.messages !== undefined) {
      if (!Array.isArray(item.messages) || item.messages.length === 0) problems.push(`${where}: messages`);
      else {
        for (const message of item.messages) {
          if (
            !isObject(message) ||
            typeof message.content !== "string" ||
            !["user", "assistant"].includes(String(message.role))
          ) {
            problems.push(`${where}: a message`);
          }
          for (const attachment of (isObject(message) && Array.isArray(message.attachments)
            ? message.attachments
            : []) as unknown[]) {
            if (!isObject(attachment) || typeof attachment.mime !== "string") problems.push(`${where}: an attachment`);
            else if (!attachment.dataBase64 && !Array.isArray(attachment.pdf))
              problems.push(`${where}: an attachment's bytes`);
          }
        }
      }
    }
    if (!Array.isArray(item.checks) || item.checks.length === 0) {
      problems.push(`${where}: checks`);
      continue;
    }
    for (const [at, check] of item.checks.entries()) {
      if (!isObject(check) || typeof check.path !== "string") {
        problems.push(`${where} check ${at + 1}: path`);
        continue;
      }
      const tests = TESTS.filter((test) => test in check);
      if (tests.length !== 1) problems.push(`${where} check ${at + 1}: exactly one test`);
      if (typeof check.matches === "string") {
        try {
          new RegExp(check.matches, "iu");
        } catch {
          problems.push(`${where} check ${at + 1}: expression`);
        }
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------------------------
// The checks

/** Text as the checks compare it: no accents, lower case, one space. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();
}

/** The words of a value, its keys left out: what a text check reads. */
export function textOf(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((item) => textOf(item)).join("\n");
  if (isObject(value))
    return Object.values(value)
      .map((item) => textOf(item))
      .join("\n");
  return "";
}

type Step = { key: string } | { index: number } | { every: true };

function stepsOf(path: string): Step[] {
  if (path === "$" || path === "") return [];
  const steps: Step[] = [];
  const pattern = /([^.[\]]+)|\[(\*|-?\d+)\]/gu;
  for (let match = pattern.exec(path); match; match = pattern.exec(path)) {
    if (match[1] !== undefined) steps.push({ key: match[1] });
    else if (match[2] === "*") steps.push({ every: true });
    else steps.push({ index: Number(match[2]) });
  }
  return steps;
}

/** The values at a path (none when it leads nowhere; many through `[*]`). */
export function valuesAt(value: unknown, path: string): unknown[] {
  let current: unknown[] = [value];
  for (const step of stepsOf(path)) {
    const next: unknown[] = [];
    for (const item of current) {
      if ("key" in step) {
        if (isObject(item) && Object.hasOwn(item, step.key)) next.push(item[step.key]);
      } else if ("index" in step) {
        if (Array.isArray(item)) {
          const at = step.index < 0 ? item.length + step.index : step.index;
          if (at >= 0 && at < item.length) next.push(item[at]);
        }
      } else if (Array.isArray(item)) {
        next.push(...item);
      }
    }
    current = next;
  }
  return current;
}

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0) ||
  (isObject(value) && Object.keys(value).length === 0);

const shown = (value: unknown): string => {
  const text = JSON.stringify(value) ?? "undefined";
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
};

/**
 * The dates, amounts, CPFs and lawsuit numbers written in a text, each in one form. A number is told apart by the
 * digits around it, never by a word boundary: in a JSON text a date may follow an escaped line break ("\n10/08").
 */
export function groundsOf(text: string, kind: GroundKind): string[] {
  const found = new Set<string>();
  if (kind === "dates") {
    for (const m of text.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/gu)) {
      found.add(`${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`);
    }
    for (const m of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/gu)) found.add(`${m[1]}-${m[2]}-${m[3]}`);
  } else if (kind === "money") {
    for (const m of text.matchAll(/R\$\s?(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{2}))?/gu)) {
      found.add(`${Number(m[1]!.replace(/\./gu, ""))},${m[2] ?? "00"}`);
    }
  } else if (kind === "cpf") {
    for (const m of text.matchAll(/(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)|(?<![\d.])\d{11}(?!\d)/gu))
      found.add(m[0].replace(/\D/gu, ""));
  } else {
    for (const m of text.matchAll(/(?<!\d)\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}(?!\d)/gu))
      found.add(m[0].replace(/\D/gu, ""));
  }
  return [...found];
}

/** Why the answer fails one check, or null when it passes. `source` is the text of what the case gave the model. */
export function checkFailure(output: unknown, check: EvalCheck, source: string): string | null {
  const values = valuesAt(output, check.path);
  const at = check.path || "$";
  if (check.empty !== undefined) {
    const empty = values.length === 0 || values.every((value) => isEmpty(value));
    if (empty === check.empty) return null;
    return check.empty ? `${at}: esperado vazio, veio ${shown(values[0])}` : `${at}: veio vazio`;
  }
  if (values.length === 0) return `${at}: não veio`;
  for (const value of values) {
    const failure = valueFailure(value, check, source);
    if (failure) return `${at}: ${failure}`;
  }
  return null;
}

function valueFailure(value: unknown, check: EvalCheck, source: string): string | null {
  if ("equals" in check) {
    return canonicalJson(value) === canonicalJson(check.equals)
      ? null
      : `esperado ${shown(check.equals)}, veio ${shown(value)}`;
  }
  if (check.oneOf) {
    const allowed = check.oneOf.map((item) => canonicalJson(item));
    return allowed.includes(canonicalJson(value)) ? null : `esperado um de ${shown(check.oneOf)}, veio ${shown(value)}`;
  }
  const text = fold(textOf(value));
  if (check.includes) {
    const missing = check.includes.filter((word) => !text.includes(fold(word)));
    return missing.length === 0 ? null : `faltou ${shown(missing)}`;
  }
  if (check.includesAny) {
    return check.includesAny.some((word) => text.includes(fold(word)))
      ? null
      : `faltou um de ${shown(check.includesAny)}`;
  }
  if (check.excludes) {
    const present = check.excludes.filter((word) => text.includes(fold(word)));
    return present.length === 0 ? null : `não devia trazer ${shown(present)}`;
  }
  if (check.matches !== undefined) {
    return new RegExp(check.matches, "iu").test(textOf(value)) ? null : `não segue /${check.matches}/`;
  }
  if (check.count) {
    const size = Array.isArray(value) ? value.length : typeof value === "string" ? value.length : null;
    if (size === null) return `não é lista nem texto: ${shown(value)}`;
    if (check.count.min !== undefined && size < check.count.min) return `${size}, menos que ${check.count.min}`;
    if (check.count.max !== undefined && size > check.count.max) return `${size}, mais que ${check.count.max}`;
    return null;
  }
  if (check.between) {
    if (typeof value !== "number") return `não é número: ${shown(value)}`;
    if (check.between.min !== undefined && value < check.between.min) return `${value}, menos que ${check.between.min}`;
    if (check.between.max !== undefined && value > check.between.max) return `${value}, mais que ${check.between.max}`;
    return null;
  }
  if (check.order) {
    // A text is read line by line: a chronology or a piece written as lines of facts.
    const lines = typeof value === "string" ? value.split(/\n+/u).filter((line) => line.trim() !== "") : null;
    if (!Array.isArray(value) && !lines) return `não é lista nem texto: ${shown(value)}`;
    const items = (lines ?? (value as unknown[])).map((item) => fold(textOf(item)));
    let from = 0;
    for (const word of check.order) {
      const found = items.findIndex((item, index) => index >= from && item.includes(fold(word)));
      if (found < 0) return `"${word}" fora de ordem ou ausente`;
      from = found;
    }
    return null;
  }
  if (check.grounded) {
    const own = textOf(value);
    for (const kind of check.grounded) {
      const known = new Set(groundsOf(source, kind));
      const invented = groundsOf(own, kind).filter((item) => !known.has(item));
      if (invented.length > 0) return `${kind} que a entrada não traz: ${shown(invented)}`;
    }
    return null;
  }
  return "check sem teste";
}

/** The text of everything the case gives the model: what a grounded check compares with. */
export function sourceText(item: EvalCase): string {
  const parts = [textOf(item.input), item.firmPrefix ?? ""];
  for (const message of item.messages ?? []) {
    parts.push(message.content);
    for (const attachment of message.attachments ?? []) parts.push(...(attachment.pdf ?? []).flat());
  }
  return parts.join("\n");
}

// ---------------------------------------------------------------------------------------------------------------
// The schema, as written (the provider is given it without the limits it refuses; the answer is held to all of it)

const typeOf = (value: unknown): string => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
};

const fits = (value: unknown, type: string): boolean => {
  const actual = typeOf(value);
  return actual === type || (type === "number" && actual === "integer");
};

/** Where an answer breaks its schema: a list of `path: rule`, empty when it fits. */
export function schemaProblems(schema: unknown, value: unknown, path = "$"): string[] {
  if (!isObject(schema)) return [];
  const problems: string[] = [];
  const type = schema.type;
  if (typeof type === "string" || Array.isArray(type)) {
    const types = (Array.isArray(type) ? type : [type]).filter((t): t is string => typeof t === "string");
    if (!types.some((t) => fits(value, t))) return [`${path}: tipo ${typeOf(value)}, esperado ${types.join(" ou ")}`];
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((option) => canonicalJson(option) === canonicalJson(value))) {
    problems.push(`${path}: ${shown(value)} fora de ${shown(schema.enum)}`);
  }
  if ("const" in schema && canonicalJson(schema.const) !== canonicalJson(value)) problems.push(`${path}: const`);
  for (const key of ["anyOf", "oneOf"] as const) {
    const options = schema[key];
    if (Array.isArray(options)) {
      const passing = options.filter((option) => schemaProblems(option, value, path).length === 0).length;
      if (key === "anyOf" ? passing === 0 : passing !== 1) problems.push(`${path}: ${key}`);
    }
  }
  if (Array.isArray(schema.allOf)) for (const part of schema.allOf) problems.push(...schemaProblems(part, value, path));
  if (typeof value === "string") {
    const length = [...value].length;
    if (typeof schema.maxLength === "number" && length > schema.maxLength) {
      problems.push(`${path}: ${length} caracteres, mais que ${schema.maxLength}`);
    }
    if (typeof schema.minLength === "number" && length < schema.minLength) {
      problems.push(`${path}: ${length} caracteres, menos que ${schema.minLength}`);
    }
    if (typeof schema.pattern === "string" && !new RegExp(schema.pattern, "u").test(value)) {
      problems.push(`${path}: não segue ${schema.pattern}`);
    }
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum)
      problems.push(`${path}: menor que ${schema.minimum}`);
    if (typeof schema.maximum === "number" && value > schema.maximum)
      problems.push(`${path}: maior que ${schema.maximum}`);
    if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum)
      problems.push(`${path}: mínimo`);
    if (typeof schema.exclusiveMaximum === "number" && value >= schema.exclusiveMaximum)
      problems.push(`${path}: máximo`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
      problems.push(`${path}: ${value.length} itens, mais que ${schema.maxItems}`);
    }
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      problems.push(`${path}: ${value.length} itens, menos que ${schema.minItems}`);
    }
    if (schema.items !== undefined) {
      value.forEach((item, index) => problems.push(...schemaProblems(schema.items, item, `${path}[${index}]`)));
    }
  }
  if (isObject(value)) {
    const properties = isObject(schema.properties) ? schema.properties : {};
    for (const key of Array.isArray(schema.required) ? schema.required : []) {
      if (typeof key === "string" && !Object.hasOwn(value, key)) problems.push(`${path}.${key}: falta`);
    }
    for (const [key, item] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) problems.push(...schemaProblems(properties[key], item, `${path}.${key}`));
      else if (schema.additionalProperties === false) problems.push(`${path}.${key}: não previsto`);
      else if (isObject(schema.additionalProperties)) {
        problems.push(...schemaProblems(schema.additionalProperties, item, `${path}.${key}`));
      }
    }
  }
  return problems;
}

/** Every reason an answer fails its case: the schema first, then each fact. */
export function caseFailures(version: Pick<RunVersion, "outputSchema">, item: EvalCase, output: unknown): string[] {
  const failures = schemaProblems(version.outputSchema, output).map((problem) => `esquema: ${problem}`);
  const source = sourceText(item);
  for (const check of item.checks) {
    const failure = checkFailure(output, check, source);
    if (failure) failures.push(check.why ? `${failure} (${check.why})` : failure);
  }
  return failures;
}

// ---------------------------------------------------------------------------------------------------------------
// The cost, before and after

/** The messages as the product sends them: an invented PDF drawn into its bytes. */
export function messagesOf(item: EvalCase): ChatMessage[] | undefined {
  if (!item.messages) return undefined;
  return item.messages.map((message) => {
    const attachments = (message.attachments ?? []).map((attachment): ChatAttachment => ({
      kind: attachment.kind,
      mime: attachment.mime,
      dataBase64: attachment.dataBase64 ?? pdfFromLines(attachment.pdf ?? []),
    }));
    return { role: message.role, content: message.content, ...(attachments.length > 0 ? { attachments } : {}) };
  });
}

/**
 * Tokens a text may take, counted high: two characters a token, where Portuguese runs near four and a JSON of ids and
 * hashes near two and a half.
 */
const tokensOfText = (text: string): number => Math.ceil(text.length / 2);

/** The most an image (Anthropic scales any image to at most about 1.15 megapixels) and a PDF's page may take. */
export const IMAGE_TOKENS_MOST = 1_600;
export const PDF_PAGE_TOKENS_MOST = 3_000;

/**
 * The most one call of a case may cost, in micros of a dollar: the instructions as a write of the cache, everything
 * else as input (the schema included), the whole output cap as output. Null when the model has no price.
 */
export function worstCostMicros(
  version: RunVersion,
  item: EvalCase,
  prices: PriceBook,
  day: string,
  messages: ChatMessage[] | undefined = messagesOf(item),
): number | null {
  const sent = messages ?? [{ role: "user" as const, content: canonicalJson(item.input) }];
  let input = tokensOfText(canonicalJson(version.outputSchema)) + 50;
  for (const message of sent) {
    input += tokensOfText(message.content) + 10;
    for (const attachment of message.attachments ?? []) {
      input +=
        attachment.kind === "document"
          ? pdfPages(attachment.dataBase64) * PDF_PAGE_TOKENS_MOST
          : attachment.kind === "image"
            ? IMAGE_TOKENS_MOST
            : tokensOfText(attachment.dataBase64);
    }
  }
  const prefix = tokensOfText(version.systemPrompt) + tokensOfText(item.firmPrefix ?? "");
  return costMicros(
    prices,
    version.model,
    { in: input, out: version.maxTokens, cacheRead: 0, cacheWrite: prefix },
    day,
  );
}

/** The store of an evaluation: in memory, one run per case, never a replay, priced from the book. */
export class EvalRunStore implements RunStore {
  private readonly versions: Map<string, RunVersion>;
  private readonly prices: PriceBook;
  private readonly day: string;
  private sequence = 0;
  readonly finished: (FinishInput & { costUsdMicros: number | null })[] = [];

  constructor(versions: RunVersion[], prices: PriceBook, day: string) {
    this.versions = new Map(versions.map((version) => [version.task, version]));
    this.prices = prices;
    this.day = day;
  }

  async reserve(input: ReserveInput): Promise<Reserved> {
    const version = this.versions.get(input.task);
    if (!version) return { kind: "refused", code: "version_missing" };
    this.sequence += 1;
    return { kind: "started", runId: `eval-${this.sequence}`, versionId: version.id };
  }

  async version(id: string): Promise<RunVersion | null> {
    return [...this.versions.values()].find((version) => version.id === id) ?? null;
  }

  async finish(input: FinishInput): Promise<Finished> {
    const usage = input.usage ?? null;
    const cost = usage
      ? costMicros(
          this.prices,
          usage.model,
          {
            in: usage.tokensIn,
            out: usage.tokensOut,
            cacheRead: usage.cacheReadTokensIn,
            cacheWrite: usage.cacheWriteTokensIn,
          },
          this.day,
        )
      : 0;
    this.finished.push({ ...input, costUsdMicros: cost });
    return { status: input.status, costUsdMicros: cost ?? 0, priced: cost !== null, approval: null, shadow: false };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The run

export type CaseStatus = "passed" | "failed" | "error" | "skipped";

export interface CaseReport {
  name: string;
  status: CaseStatus;
  /** Why it failed: the schema's rule or the fact, or the run's code. */
  failures: string[];
  costUsdMicros: number;
  /** False when a call's model had no price: the cost is unknown, never zero. */
  priced: boolean;
  tokens: { in: number; out: number; cacheRead: number; cacheWrite: number };
  ms: number;
  output?: Record<string, unknown>;
}

export interface TaskReport {
  task: string;
  version: { id: string; number: number | null; model: string; effort: string | null; maxTokens: number } | null;
  cases: CaseReport[];
  passed: number;
  failed: number;
  skipped: number;
  costUsdMicros: number;
  tokens: { in: number; out: number; cacheRead: number; cacheWrite: number };
}

export interface EvalReport {
  provider: "anthropic" | "fake";
  limitUsd: number;
  spentUsdMicros: number;
  /** Why the run stopped before its end: the cap, the platform's account at the provider, or nothing. */
  stoppedBy: "limit" | "provider_account" | null;
  tasks: TaskReport[];
}

export interface EvalOptions {
  sets: EvalSet[];
  /** The version each set is run against (with its number, when known), or null when the task has none. */
  versionFor: (task: string) => (RunVersion & { version?: number }) | null;
  /** The provider of a version's name for a case: the real one, or a stand-in that answers the case's reference. */
  providerFor: (name: AiProviderName, item: EvalCase) => ChatProvider | null;
  providerName: "anthropic" | "fake";
  prices: PriceBook;
  limitUsd: number;
  /** The day the prices are read for, YYYY-MM-DD. */
  day: string;
  /** Called after each case, for a line of progress. */
  onCase?: (task: string, report: CaseReport) => void;
  now?: () => number;
}

const EVAL_ORG = "00000000-0000-4000-8000-00000000e7a1";
const noTokens = () => ({ in: 0, out: 0, cacheRead: 0, cacheWrite: 0 });

/**
 * Runs every case of every set through the executor and checks each answer. Stops before a call whose most could pass
 * the cap (that case and every one after it are skipped), and when the provider refuses the platform's account.
 */
export async function runEvaluation(options: EvalOptions): Promise<EvalReport> {
  const now = options.now ?? (() => Date.now());
  const limit = Math.round(options.limitUsd * 1_000_000);
  const report: EvalReport = {
    provider: options.providerName,
    limitUsd: options.limitUsd,
    spentUsdMicros: 0,
    stoppedBy: null,
    tasks: [],
  };

  for (const set of options.sets) {
    const version = options.versionFor(set.task);
    const task: TaskReport = {
      task: set.task,
      version: version
        ? {
            id: version.id,
            number: version.version ?? null,
            model: version.model,
            effort: version.effort,
            maxTokens: version.maxTokens,
          }
        : null,
      cases: [],
      passed: 0,
      failed: 0,
      skipped: 0,
      costUsdMicros: 0,
      tokens: noTokens(),
    };
    report.tasks.push(task);
    const store = version ? new EvalRunStore([version], options.prices, options.day) : null;

    for (const item of set.cases) {
      const done = (entry: CaseReport) => {
        task.cases.push(entry);
        if (entry.status === "passed") task.passed += 1;
        else if (entry.status === "skipped") task.skipped += 1;
        else task.failed += 1;
        task.costUsdMicros += entry.costUsdMicros;
        for (const key of ["in", "out", "cacheRead", "cacheWrite"] as const) task.tokens[key] += entry.tokens[key];
        report.spentUsdMicros += entry.costUsdMicros;
        options.onCase?.(set.task, entry);
      };
      const skipped = (why: string): CaseReport => ({
        name: item.name,
        status: "skipped",
        failures: [why],
        costUsdMicros: 0,
        priced: true,
        tokens: noTokens(),
        ms: 0,
      });

      if (!version || !store) {
        done(skipped("a tarefa não tem versão"));
        continue;
      }
      if (report.stoppedBy) {
        done(skipped(report.stoppedBy === "limit" ? "teto de gasto" : "a conta no provedor recusou"));
        continue;
      }
      const messages = messagesOf(item);
      const worst = worstCostMicros(version, item, options.prices, options.day, messages);
      if (worst === null && options.providerName !== "fake") {
        done(skipped(`o modelo ${version.model} não tem preço`));
        continue;
      }
      if (report.spentUsdMicros + (worst ?? 0) > limit) {
        report.stoppedBy = "limit";
        done(skipped("teto de gasto"));
        continue;
      }

      const before = store.finished.length;
      const started = now();
      const result = await runTask(
        { store, provider: (name) => options.providerFor(name, item) },
        {
          orgId: EVAL_ORG,
          task: set.task,
          lane: "ai-background",
          input: item.input,
          ...(messages ? { messages } : {}),
          ...(item.firmPrefix ? { firmPrefix: item.firmPrefix } : {}),
        },
      );
      const ms = now() - started;
      const finished = store.finished.slice(before);
      const tokens = noTokens();
      let cost = 0;
      let priced = true;
      for (const run of finished) {
        const usage: ChatUsage | null = run.usage ?? null;
        if (usage) {
          tokens.in += usage.tokensIn;
          tokens.out += usage.tokensOut;
          tokens.cacheRead += usage.cacheReadTokensIn;
          tokens.cacheWrite += usage.cacheWriteTokensIn;
        }
        if (run.costUsdMicros === null) priced = false;
        else cost += run.costUsdMicros;
      }
      const base = { name: item.name, costUsdMicros: cost, priced, tokens, ms };

      if (result.kind === "finished" || result.kind === "replayed") {
        const failures = caseFailures(version, item, result.output);
        done({ ...base, status: failures.length === 0 ? "passed" : "failed", failures, output: result.output });
      } else {
        const code = result.code;
        if (code === "provider_account") report.stoppedBy = "provider_account";
        done({ ...base, status: "error", failures: [`a execução não respondeu: ${code}`] });
      }
      if (report.spentUsdMicros > limit) report.stoppedBy = "limit";
    }
  }
  return report;
}

// ---------------------------------------------------------------------------------------------------------------
// The command line (scripts/avaliar.mjs)

export interface EvalArgs {
  /** The tasks whose sets run; empty, every set. */
  tasks: string[];
  /** `latest`, `active` or a version's id. */
  version: string;
  /** The cap in dollars, when given. */
  limitUsd: number | null;
  out: string | null;
  versionsFile: string | null;
  help: boolean;
}

/** The cap when none is given and no real key is used: what a run of the stand-in may be held to. */
export const DEFAULT_LIMIT_USD = 2;

/** `--task a,b` (or repeated), `--version`, `--limit-usd`, `--out`, `--versions-file`, `--help`; `--x=y` too. */
export function parseEvalArgs(argv: readonly string[]): EvalArgs | { error: string } {
  const args: EvalArgs = { tasks: [], version: "latest", limitUsd: null, out: null, versionsFile: null, help: false };
  const valued = new Set(["--task", "--version", "--limit-usd", "--out", "--versions-file"]);
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i]!;
    if (raw === "--help" || raw === "-h") {
      args.help = true;
      continue;
    }
    const equal = raw.indexOf("=");
    const flag = raw.startsWith("--") && equal > 0 ? raw.slice(0, equal) : raw;
    if (!valued.has(flag)) return { error: `opção desconhecida: ${raw}` };
    const value = flag === raw ? argv[++i] : raw.slice(equal + 1);
    if (value === undefined || value === "" || (flag === raw && value.startsWith("--"))) {
      return { error: `${flag} pede um valor` };
    }
    if (flag === "--task") {
      args.tasks.push(
        ...value
          .split(",")
          .map((task) => task.trim())
          .filter(Boolean),
      );
    } else if (flag === "--version") {
      args.version = value;
    } else if (flag === "--limit-usd") {
      const limit = Number(value.replace(",", "."));
      if (!Number.isFinite(limit) || limit <= 0)
        return { error: "--limit-usd pede um valor em dólares maior que zero" };
      args.limitUsd = limit;
    } else if (flag === "--out") {
      args.out = value;
    } else {
      args.versionsFile = value;
    }
  }
  return args;
}

/**
 * The cap a run is held to: with a real key, only the one given (a run that pays never starts on a default); with the
 * stand-in, the one given or US$ 2.
 */
export function limitOf(args: Pick<EvalArgs, "limitUsd">, real: boolean): number | { error: string } {
  if (args.limitUsd !== null) return args.limitUsd;
  if (real) return { error: "com a chave da Anthropic, o teto é obrigatório: --limit-usd <dólares>" };
  return DEFAULT_LIMIT_USD;
}

// ---------------------------------------------------------------------------------------------------------------
// The report a person reads

const usd = (micros: number): string => `US$ ${(micros / 1_000_000).toFixed(4).replace(".", ",")}`;
const count = (value: number): string => value.toLocaleString("pt-BR");

const pad = (text: string, width: number): string =>
  text.length >= width ? text : text + " ".repeat(width - text.length);

/** The table of the run, one line per task, then each case that did not pass and why. */
export function formatReport(report: EvalReport): string {
  const lines: string[] = [];
  lines.push(
    `Avaliação · provedor ${report.provider === "fake" ? "de teste (as respostas são as de referência)" : report.provider}` +
      ` · teto US$ ${report.limitUsd.toFixed(2).replace(".", ",")} · gasto ${usd(report.spentUsdMicros)}`,
  );
  if (report.stoppedBy === "limit") lines.push("Parou antes do teto: os casos que faltavam não rodaram.");
  if (report.stoppedBy === "provider_account") lines.push("Parou: o provedor recusou a conta (a chave ou o crédito).");
  lines.push("");
  const header = ["Tarefa", "Versão", "Passaram", "Falharam", "Pulados", "Custo", "Tokens entrada", "Tokens saída"];
  const rows = report.tasks.map((task) => [
    task.task,
    task.version
      ? `${task.version.number === null ? "" : `v${task.version.number} `}${task.version.model}`
      : "sem versão",
    String(task.passed),
    String(task.failed),
    String(task.skipped),
    usd(task.costUsdMicros) +
      (report.provider !== "fake" && task.cases.some((entry) => !entry.priced) ? " sem preço" : ""),
    count(task.tokens.in + task.tokens.cacheRead + task.tokens.cacheWrite),
    count(task.tokens.out),
  ]);
  const widths = header.map((title, column) => Math.max(title.length, ...rows.map((row) => row[column]!.length)));
  lines.push(
    header
      .map((title, column) => pad(title, widths[column]!))
      .join("  ")
      .trimEnd(),
  );
  lines.push(widths.map((width) => "-".repeat(width)).join("  "));
  for (const row of rows)
    lines.push(
      row
        .map((cell, column) => pad(cell, widths[column]!))
        .join("  ")
        .trimEnd(),
    );
  const total = report.tasks.reduce(
    (sum, task) => ({
      passed: sum.passed + task.passed,
      failed: sum.failed + task.failed,
      skipped: sum.skipped + task.skipped,
    }),
    { passed: 0, failed: 0, skipped: 0 },
  );
  lines.push("");
  lines.push(`Casos: ${total.passed} passaram, ${total.failed} falharam, ${total.skipped} pulados.`);
  for (const task of report.tasks) {
    for (const entry of task.cases) {
      if (entry.status === "passed") continue;
      const label = entry.status === "skipped" ? "pulado" : entry.status === "error" ? "erro" : "falhou";
      lines.push(`${task.task} · ${entry.name} · ${label}`);
      for (const failure of entry.failures) lines.push(`    ${failure}`);
    }
  }
  return lines.join("\n");
}

/**
 * The exit code of a run: 0 every case ran and passed; 1 a case failed or gave no answer; 3 a case did not run (the
 * cap, the account, a model with no price, a task with no version), so the run says nothing of it.
 */
export function exitCodeOf(report: EvalReport): number {
  if (report.tasks.some((task) => task.failed > 0)) return 1;
  if (report.stoppedBy || report.tasks.some((task) => task.skipped > 0)) return 3;
  return 0;
}
