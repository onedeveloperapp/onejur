// The app's failures reach ops.alerts through the server's own role (C21), against the embedded database.
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

const url = process.env.EMBEDDED_DB_URL;

describe.skipIf(!url)("a failure of the app", () => {
  const admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
  afterAll(async () => {
    await admin.end({ timeout: 5 });
  });

  it("is counted by route and code in its window, never with its message", async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    const { countFailure, failureKey } = await import("./alerts.ts");
    const failure = Object.assign(new Error("Maria Exemplo, CPF 529.982.247-25"), { code: "23505" });
    await countFailure("action:/casos/abrir", failure);
    await countFailure("action:/casos/abrir", failure);
    const [row] =
      await admin`select count, code from ops.alerts where kind = 'app_failure' and key = 'action:/casos/abrir'`;
    expect(row).toEqual({ count: 2, code: "23505" });
    expect(failureKey(new Error("Maria Exemplo"))).toBe("Error");
  });
});
