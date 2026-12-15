// The worker's door for OpenWA's deliveries (the user, 2026-12-15): nothing is read before the signature checks over
// the raw body, a body that is not JSON is refused, a delivery with nothing of a person's applies nothing, and one the
// database could not take answers 503 so that OpenWA brings it again.
import { createHmac } from "node:crypto";
import type { Sql } from "postgres";
import { describe, expect, it, vi } from "vitest";
import { takeOpenWaDelivery } from "./openwa-ingress.ts";

const SECRET = "segredo-de-teste-0123456789";
const sign = (raw: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;

/** A stand-in of the database: begin runs the callback with a tx that answers `rows`, or throws. */
function fakeSql(rows: unknown[] | Error) {
  const begin = vi.fn(async (run: (tx: unknown) => unknown) => {
    if (rows instanceof Error) throw rows;
    const tx = Object.assign(() => Promise.resolve(rows), { json: (value: unknown) => value });
    return run(tx);
  });
  return { sql: { begin } as unknown as Sql, begin };
}

const received = JSON.stringify({
  event: "message.received",
  sessionId: "onejur-escritorio-aaaa",
  data: {
    id: "false_5562999990011@c.us_IN1",
    from: "5562999990011@c.us",
    type: "chat",
    body: "Oi.",
    timestamp: 1_765_800_000,
    isGroup: false,
  },
});

describe("the door of OpenWA's deliveries", () => {
  it("refuses a delivery whose signature does not check, before reading it", async () => {
    const { sql, begin } = fakeSql([{ n: 1 }]);
    expect(await takeOpenWaDelivery(sql, SECRET, received, null)).toEqual({ status: 401, body: "unsigned" });
    expect(await takeOpenWaDelivery(sql, SECRET, received, sign(received, "outro-segredo-0123456"))).toMatchObject({
      status: 401,
    });
    expect(await takeOpenWaDelivery(sql, SECRET, `${received} `, sign(received))).toMatchObject({ status: 401 });
    expect(begin).not.toHaveBeenCalled();
  });

  it("refuses a signed body that is not JSON", async () => {
    const { sql, begin } = fakeSql([{ n: 1 }]);
    expect(await takeOpenWaDelivery(sql, SECRET, "{nao", sign("{nao"))).toEqual({ status: 400, body: "unreadable" });
    expect(begin).not.toHaveBeenCalled();
  });

  it("applies nothing of a delivery that says nothing of a person", async () => {
    const { sql, begin } = fakeSql([{ n: 1 }]);
    const raw = JSON.stringify({ event: "session.status", sessionId: "onejur-escritorio-aaaa", data: {} });
    expect(await takeOpenWaDelivery(sql, SECRET, raw, sign(raw))).toEqual({ status: 200, body: "ok", applied: 0 });
    expect(begin).not.toHaveBeenCalled();
  });

  it("applies a person's message and says how many events went in", async () => {
    const { sql, begin } = fakeSql([{ n: 1 }]);
    expect(await takeOpenWaDelivery(sql, SECRET, received, sign(received))).toEqual({
      status: 200,
      body: "ok",
      applied: 1,
    });
    expect(begin).toHaveBeenCalledTimes(1);
  });

  it("answers 503 when the database could not take it, so that OpenWA brings it again", async () => {
    const { sql } = fakeSql(new Error("connection lost"));
    expect(await takeOpenWaDelivery(sql, SECRET, received, sign(received))).toEqual({
      status: 503,
      body: "not_applied",
    });
  });
});
