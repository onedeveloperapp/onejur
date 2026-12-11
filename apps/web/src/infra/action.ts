// Every write is a server action made by action(schema, handler) (docs/PLANO.md 4.3): the session, the firm, the
// validation by the zod schema declared once for the form, the action and the column, one transaction through the db
// module, and an envelope with a code (never a sentence) and the marks that moved. A read is never a server action.
import type { TransactionSql } from "postgres";
import type { z } from "zod";
import { DatabaseRefusal, operatorWrite, write, type Viewer } from "./db.ts";
import { currentClaims } from "./session.ts";

export type Envelope<T> =
  { ok: true; data: T; marks: Record<string, number> } | { ok: false; code: string; fields?: Record<string, string> };

export interface ActionContext {
  tx: TransactionSql;
  viewer: Viewer;
}

/** The code of a refusal: our own codes and SQLSTATEs pass; anything else is a generic failure, with no message. */
export function refusalCode(error: unknown): string {
  if (error instanceof DatabaseRefusal) return error.code;
  const raw = error as { code?: unknown; message?: unknown } | null;
  if (typeof raw?.code === "string" && /^[0-9A-Z]{5}$/u.test(raw.code)) {
    // A function raises its own code as the message with an SQLSTATE: the message is the code.
    if (typeof raw.message === "string" && /^[a-z][a-z0-9_]{2,63}$/u.test(raw.message)) return raw.message;
    return `sql_${raw.code}`;
  }
  return "failed";
}

export interface ActionOptions {
  /** The viewer's codes the command runs for: ok by default; founding or joining a firm allows no_firm. */
  allow?: readonly Viewer["code"][];
}

export function action<S extends z.ZodType, R>(
  schema: S,
  handler: (input: z.infer<S>, context: ActionContext) => Promise<R>,
  options: ActionOptions = {},
): (input: unknown) => Promise<Envelope<R>> {
  return async (input) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.code;
      return { ok: false, code: "invalid", fields };
    }
    const claims = await currentClaims();
    if (!claims) return { ok: false, code: "no_session" };
    try {
      const { result, marks } = await write(
        claims,
        (tx, viewer) => handler(parsed.data, { tx, viewer }),
        options.allow,
      );
      return { ok: true, data: result, marks };
    } catch (error) {
      return { ok: false, code: refusalCode(error) };
    }
  };
}

/**
 * An act of the operator (docs/PLANO.md 4.2): the same envelope, in the operator's transaction (operatorWrite), with no
 * marks of a firm to give back.
 */
export function operatorAction<S extends z.ZodType, R>(
  schema: S,
  handler: (input: z.infer<S>, context: { tx: TransactionSql }) => Promise<R>,
): (input: unknown) => Promise<Envelope<R>> {
  return async (input) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.code;
      return { ok: false, code: "invalid", fields };
    }
    const claims = await currentClaims();
    if (!claims) return { ok: false, code: "no_session" };
    try {
      const result = await operatorWrite(claims, (tx) => handler(parsed.data, { tx }));
      return { ok: true, data: result, marks: {} };
    } catch (error) {
      return { ok: false, code: refusalCode(error) };
    }
  };
}

export interface StepsContext {
  /** One write of the command (the same transaction action() opens); the vendor is called between two of them. */
  run: <T>(work: (tx: TransactionSql, viewer: Viewer) => Promise<T>) => Promise<T>;
}

/**
 * A command that calls a vendor (docs/PLANO.md 4.5: an external call never inside a transaction): what the database
 * holds first, the vendor, then what it answered, each run its own transaction through the db module, the marks of
 * every run given back together. A vendor's refusal is thrown as a DatabaseRefusal with its code, as the database's own are said.
 */
export function stepsAction<S extends z.ZodType, R>(
  schema: S,
  handler: (input: z.infer<S>, context: StepsContext) => Promise<R>,
  options: ActionOptions = {},
): (input: unknown) => Promise<Envelope<R>> {
  return async (input) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.code;
      return { ok: false, code: "invalid", fields };
    }
    const claims = await currentClaims();
    if (!claims) return { ok: false, code: "no_session" };
    const marks: Record<string, number> = {};
    const run: StepsContext["run"] = async (work) => {
      const done = await write(claims, work, options.allow);
      Object.assign(marks, done.marks);
      return done.result;
    };
    try {
      const result = await handler(parsed.data, { run });
      return { ok: true, data: result, marks };
    } catch (error) {
      return { ok: false, code: refusalCode(error) };
    }
  };
}

/**
 * An act of the operator that calls a vendor (docs/PLANO.md 4.5): stepsAction's order, each write its own operator's
 * transaction (operatorWrite), the vendor called between two of them.
 */
export function operatorStepsAction<S extends z.ZodType, R>(
  schema: S,
  handler: (
    input: z.infer<S>,
    context: { run: <T>(work: (tx: TransactionSql) => Promise<T>) => Promise<T> },
  ) => Promise<R>,
): (input: unknown) => Promise<Envelope<R>> {
  return async (input) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.code;
      return { ok: false, code: "invalid", fields };
    }
    const claims = await currentClaims();
    if (!claims) return { ok: false, code: "no_session" };
    try {
      const result = await handler(parsed.data, { run: (work) => operatorWrite(claims, work) });
      return { ok: true, data: result, marks: {} };
    } catch (error) {
      return { ok: false, code: refusalCode(error) };
    }
  };
}
