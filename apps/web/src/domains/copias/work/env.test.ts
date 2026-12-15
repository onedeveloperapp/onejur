// The keys every copy is encrypted to (D46) and the keys of the objects outside, as the copies' process reads them.
import { describe, expect, it } from "vitest";
import { dumpKey, erasureKey, fileKey, recipientsOf, stampOf } from "./env.ts";
import { lineOf, textOf } from "./erasures.ts";
import { libpqEnv } from "./programs.ts";

const KEY_A = `age1${"q".repeat(58)}`;
const KEY_B = `age1${"p".repeat(58)}`;

describe("the copies' keys and names", () => {
  it("takes the public keys only when every one is an age recipient", () => {
    expect(recipientsOf(`${KEY_A}, ${KEY_B}`)).toEqual([KEY_A, KEY_B]);
    expect(recipientsOf(`${KEY_A}\n${KEY_A}`)).toEqual([KEY_A]);
    expect(recipientsOf(`${KEY_A} chave-errada`)).toEqual([]);
    expect(recipientsOf(undefined)).toEqual([]);
    // A letter bech32 never writes.
    expect(recipientsOf(`age1${"b".repeat(58)}`)).toEqual([]);
  });

  it("names the objects outside so they sort by their instant", () => {
    const at = new Date("2099-01-02T06:00:00.123Z");
    expect(stampOf(at)).toBe("20990102T060000123Z");
    expect(dumpKey(at, "7")).toBe("despejos/20990102T060000123Z-7.dump.age");
    expect(fileKey("firm-files", "org/x/reading/y")).toBe("arquivos/firm-files/org/x/reading/y.age");
    expect(erasureKey(at, "9")).toBe("apagamentos/20990102T060000123Z-9.json");
    expect(erasureKey(new Date("2099-01-01T00:00:00Z"), "1") < erasureKey(at, "9")).toBe(true);
  });

  it("writes a line of the erasures' log with ids and instant only, and reads back only such a line", () => {
    const line = {
      id: "12",
      kind: "person" as const,
      firm: "00000000-0000-4000-8000-00000000000a",
      subject: "00000000-0000-4000-8000-00000000000b",
      done_at: "2099-01-02T06:00:00.000Z",
    };
    expect(lineOf(textOf(line))).toEqual(line);
    expect(Object.keys(JSON.parse(textOf(line))).sort()).toEqual(["done_at", "firm", "id", "kind", "subject", "v"]);
    expect(lineOf('{"v":1,"id":"1","kind":"person","firm":null,"subject":null,"done_at":"x"}')).toBeNull();
    expect(lineOf(textOf({ ...line, kind: "firm" }))).toBeNull();
    expect(lineOf("não é uma linha")).toBeNull();
  });

  it("gives pg_dump its login by the environment, never on the command line", () => {
    const env = libpqEnv("postgresql://postgres.abcd:s%40nha@aws-0-sa-east-1.pooler.supabase.com:5432/postgres");
    expect(env).toMatchObject({
      PGHOST: "aws-0-sa-east-1.pooler.supabase.com",
      PGPORT: "5432",
      PGUSER: "postgres.abcd",
      PGPASSWORD: "s@nha",
      PGDATABASE: "postgres",
      PGSSLMODE: "require",
    });
    expect(() => libpqEnv("https://exemplo.test")).toThrow();
  });
});
