import { describe, expect, it } from "vitest";
import { registry } from "./registry.ts";
import { failureCode } from "./runtime.ts";
import { PermanentError } from "./types.ts";

describe("the worker's registry", () => {
  it("gives every declared kind its handler, with neutral names and a lease longer than a few seconds", () => {
    const kinds = registry();
    expect(kinds.length).toBeGreaterThan(0);
    for (const kind of kinds) {
      expect(kind.kind).toMatch(/^[a-z]+\.[a-z_]+$/);
      expect(kind.kind).not.toMatch(/one|onejuri/i);
      expect(kind.leaseSeconds).toBeGreaterThanOrEqual(5);
      expect(typeof kind.handler).toBe("function");
      if (kind.trigger === "P") expect(kind.every).toBeTruthy();
    }
  });

  it("gives every kind by event or by stored instant its net, and no periodic kind one (the queue is never the truth)", () => {
    for (const kind of registry()) {
      if (kind.trigger === "P") expect(kind.reconciler, kind.kind).toBeUndefined();
      else expect(kind.reconciler, kind.kind).toMatch(/^worker\.reconcile_[a-z_]+$/);
    }
  });
});

describe("the code of a failure", () => {
  it("keeps a code and never a message, which may carry a person's data", () => {
    expect(failureCode(new PermanentError("document_unreadable"))).toBe("document_unreadable");
    expect(failureCode(Object.assign(new Error("Maria da Silva, CPF 123.456.789-09"), { code: "23505" }))).toBe(
      "23505",
    );
    expect(failureCode(new Error("Maria da Silva, CPF 123.456.789-09"))).toBe("handler_error");
    expect(failureCode(Object.assign(new Error("x"), { code: "a code with spaces and a name" }))).toBe("handler_error");
    expect(failureCode(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe("deadline");
  });
});
