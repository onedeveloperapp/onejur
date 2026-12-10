import { describe, expect, it } from "vitest";
import { forwardedFrom } from "./session.ts";

const from = (values: Record<string, string>) => (name: string) => values[name] ?? null;

describe("forwardedFrom", () => {
  it("sends on the browser's address, the edge's own first, and its agent", () => {
    expect(
      forwardedFrom(
        from({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1, 10.0.0.1", "user-agent": "Navegador" }),
      ),
    ).toEqual({ "x-forwarded-for": "203.0.113.7", "user-agent": "Navegador" });
    expect(forwardedFrom(from({ "x-forwarded-for": " 2001:db8::1 , 10.0.0.1" }))).toEqual({
      "x-forwarded-for": "2001:db8::1",
    });
  });

  it("leaves out what does not look like an address, and cuts a long agent", () => {
    expect(forwardedFrom(from({ "x-real-ip": "evil.example\r\nx: 1", "user-agent": "a".repeat(900) }))).toEqual({
      "user-agent": "a".repeat(512),
    });
    expect(forwardedFrom(from({}))).toEqual({});
  });
});
