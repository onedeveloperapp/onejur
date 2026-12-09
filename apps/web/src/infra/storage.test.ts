// Which credential each side uses (measure 18): the worker reads with Storage's S3 key whenever it has one, and never
// needs the project's secret key; with no key at all, every call is refused.
import { S3ObjectReader } from "@onejuri/storage/providers/s3";
import { SupabaseObjectStore } from "@onejuri/storage/providers/supabase";
import { afterEach, describe, expect, it } from "vitest";
import { objectReader, objectStore, replaceObjectStore, s3Endpoint } from "./storage.ts";

const NAMES = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "STORAGE_S3_KEY_ID", "STORAGE_S3_SECRET", "STORAGE_S3_ENDPOINT"];
const saved = Object.fromEntries(NAMES.map((name) => [name, process.env[name]]));

function only(values: Record<string, string>) {
  for (const name of NAMES) delete process.env[name];
  Object.assign(process.env, values);
  replaceObjectStore(null);
}

afterEach(() => {
  for (const name of NAMES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  replaceObjectStore(null);
});

describe("the storage of this process", () => {
  it("finds Supabase's S3 endpoint from the project's address", () => {
    expect(s3Endpoint("https://abcdefghijklmnopqrst.supabase.co")).toBe(
      "https://abcdefghijklmnopqrst.storage.supabase.co/storage/v1/s3",
    );
    expect(s3Endpoint("https://abcdefghijklmnopqrst.supabase.co/")).not.toBeNull();
    expect(s3Endpoint("https://exemplo.com")).toBeNull();
  });

  it("the worker reads with the S3 key, holding no secret key", () => {
    only({
      SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
      STORAGE_S3_KEY_ID: "chave",
      STORAGE_S3_SECRET: "segredo",
    });
    expect(objectReader()).toBeInstanceOf(S3ObjectReader);
  });

  it("the app signs with the secret key, and a machine with only that key reads with it too", () => {
    only({ SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x" });
    expect(objectStore()).toBeInstanceOf(SupabaseObjectStore);
    expect(objectReader()).toBeInstanceOf(SupabaseObjectStore);
  });

  it("with no key, every call is refused", async () => {
    only({});
    expect(await objectReader().info("org/x/upload/y")).toEqual({ ok: false, code: "refused" });
    expect(await objectStore().signUpload("org/x/upload/y")).toEqual({ ok: false, code: "refused" });
  });
});
