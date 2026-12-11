// A task's JSON Schema as the providers read it, and the first value that fits it (the stand-in's answer).

type JsonSchema = Record<string, unknown>;

const isObject = (value: unknown): value is JsonSchema =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * The properties in the order the task meant them. A model writes an answer's properties in its schema's order and
 * decides each as it writes it, so a field written before the one it depends on is decided blind. jsonb keeps an
 * object's keys in an order of its own; `required` is an array and keeps its order, so it leads (found with the real
 * model on 2026-10-26: a hearing's day was written before whether there was a hearing, and came empty every time).
 */
export function inRequiredOrder(properties: JsonSchema, required: unknown): [string, unknown][] {
  const named = Array.isArray(required)
    ? required.filter((key): key is string => typeof key === "string" && Object.hasOwn(properties, key))
    : [];
  const first = [...new Set(named)];
  const rest = Object.keys(properties).filter((key) => !first.includes(key));
  return [...first, ...rest].map((key) => [key, properties[key]]);
}

/** Limits the Messages API refuses in a structured output's schema (a 400): left out and said in the description. */
const LEFT_OUT = new Set([
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "maxItems",
]);

function limitWords(schema: JsonSchema): string[] {
  const words: string[] = [];
  if (isNumber(schema.minimum) && isNumber(schema.maximum)) words.push(`Entre ${schema.minimum} e ${schema.maximum}.`);
  else {
    if (isNumber(schema.minimum)) words.push(`No mínimo ${schema.minimum}.`);
    if (isNumber(schema.maximum)) words.push(`No máximo ${schema.maximum}.`);
  }
  if (isNumber(schema.exclusiveMinimum)) words.push(`Maior que ${schema.exclusiveMinimum}.`);
  if (isNumber(schema.exclusiveMaximum)) words.push(`Menor que ${schema.exclusiveMaximum}.`);
  if (isNumber(schema.multipleOf)) words.push(`Múltiplo de ${schema.multipleOf}.`);
  if (isNumber(schema.minLength) && schema.minLength > 0) words.push(`No mínimo ${schema.minLength} caracteres.`);
  if (isNumber(schema.maxLength)) words.push(`No máximo ${schema.maxLength} caracteres.`);
  if (isNumber(schema.minItems) && schema.minItems > 1) words.push(`No mínimo ${schema.minItems} itens.`);
  if (isNumber(schema.maxItems)) words.push(`No máximo ${schema.maxItems} itens.`);
  return words;
}

/**
 * The schema as Anthropic's structured output takes it: properties in the order `required` names them, and the limits
 * it refuses said in words instead (the answer is still checked against the schema as written). Idempotent.
 */
export function toAnthropicJsonSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map((entry) => toAnthropicJsonSchema(entry));
  if (!isObject(schema)) return schema;
  const next: JsonSchema = {};
  for (const [key, value] of Object.entries(schema)) {
    if (LEFT_OUT.has(key)) continue;
    if (key === "minItems" && isNumber(value) && value > 1) continue;
    if (key === "properties" && isObject(value)) {
      next.properties = Object.fromEntries(
        inRequiredOrder(value, schema.required).map(([name, property]) => [name, toAnthropicJsonSchema(property)]),
      );
    } else if (["items", "anyOf", "allOf", "oneOf", "not"].includes(key)) {
      next[key] = toAnthropicJsonSchema(value);
    } else if (key === "additionalProperties" && isObject(value)) {
      next[key] = toAnthropicJsonSchema(value);
    } else if ((key === "$defs" || key === "definitions") && isObject(value)) {
      next[key] = Object.fromEntries(Object.entries(value).map(([name, sub]) => [name, toAnthropicJsonSchema(sub)]));
    } else {
      next[key] = value;
    }
  }
  const words = limitWords(schema);
  if (words.length > 0) {
    const said = typeof schema.description === "string" ? schema.description.trim() : "";
    const missing = words.filter((word) => !said.includes(word));
    if (missing.length > 0) next.description = [said, ...missing].filter(Boolean).join(" ");
  }
  return next;
}

/**
 * A value that fits the schema: every property filled with the first value of its kind. The stand-in answers with it,
 * so the output contract of every task (the keys the code reads) is checked against the stand-in in CI (lesson of 0294).
 */
export function sampleOf(schema: unknown): unknown {
  if (!isObject(schema)) return null;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  if ("const" in schema) return schema.const;
  for (const key of ["anyOf", "oneOf"] as const) {
    const options = schema[key];
    if (Array.isArray(options) && options.length > 0) {
      const concrete = options.find((option) => isObject(option) && option.type !== "null") ?? options[0];
      return sampleOf(concrete);
    }
  }
  const type = Array.isArray(schema.type) ? (schema.type.find((t) => t !== "null") ?? schema.type[0]) : schema.type;
  if (type === "object") {
    const properties = isObject(schema.properties) ? schema.properties : {};
    return Object.fromEntries(inRequiredOrder(properties, schema.required).map(([key, sub]) => [key, sampleOf(sub)]));
  }
  if (type === "array") {
    const min = isNumber(schema.minItems) ? schema.minItems : 0;
    return Array.from({ length: min }, () => sampleOf(schema.items));
  }
  if (type === "integer" || type === "number") return isNumber(schema.minimum) ? schema.minimum : 0;
  if (type === "boolean") return false;
  if (type === "null") return null;
  const min = isNumber(schema.minLength) ? schema.minLength : 0;
  const text = "Resposta de teste.";
  return text.length >= min ? text : text.padEnd(min, ".");
}

/** The keys the schema requires that an object lacks: the second look after the provider's own. */
export function missingRequired(schema: Record<string, unknown>, output: Record<string, unknown>): string[] {
  const required = Array.isArray(schema.required) ? schema.required : [];
  return required.filter((key): key is string => typeof key === "string" && !Object.hasOwn(output, key));
}
