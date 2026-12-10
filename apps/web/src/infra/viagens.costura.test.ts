// The counter of trips per loader (docs/PLANO.md 4.3, the budget by kind of request; 4.8): every function a domain's
// door exports, called through the real db module against the embedded database, opens at most the transactions
// budgets.json allows ("trips"). A function a door exports that the table below does not call fails, so a new loader
// or action arrives with its count. Each transaction is one pipelined trip and its commit.
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Claims } from "./db.ts";

const url = process.env.EMBEDDED_DB_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const domainsRoot = path.join(here, "..", "domains");
const budgets = JSON.parse(readFileSync(path.join(here, "..", "..", "..", "..", "budgets.json"), "utf8")) as {
  trips: { perLoader: number; perAction: number; exceptions: Record<string, { transactions: number; why: string }> };
};

// An action reads its session from the request's cookies; here the person signed in below stands for it.
const session = vi.hoisted(() => ({ claims: null as Claims | null }));
vi.mock("./session.ts", () => ({ currentClaims: async () => session.claims }));

type Door = Record<string, unknown>;
type Doors = Record<string, Door>;
interface Call {
  kind: "loader" | "action";
  run: (doors: Doors, who: Claims, made: string[]) => Promise<unknown>;
}

function fn(doors: Doors, name: string): (...args: unknown[]) => Promise<unknown> {
  const [domain, exported] = name.split(".") as [string, string];
  return doors[domain]![exported] as (...args: unknown[]) => Promise<unknown>;
}

const reservation = { purpose: "upload", name: "Viagens.pdf", mime: "application/pdf", bytes: 10 };

/** Every function of every door, with how it is called; a refusal still counts its transaction. */
const CALLS: Record<string, Call> = {
  "plataforma.readMarks": { kind: "loader", run: (d, who) => fn(d, "plataforma.readMarks")(who, randomUUID()) },
  "plataforma.readFrame": { kind: "loader", run: (d, who) => fn(d, "plataforma.readFrame")(who) },
  "plataforma.readWaiting": { kind: "loader", run: (d, who) => fn(d, "plataforma.readWaiting")(who) },
  "plataforma.bellSeen": {
    kind: "action",
    run: async (d) => {
      const seen = (await fn(d, "plataforma.bellSeen")({})) as { ok: boolean };
      expect(seen.ok).toBe(true);
    },
  },
  "documentos.readFileToOpen": {
    kind: "loader",
    run: (d, who) => fn(d, "documentos.readFileToOpen")(who, randomUUID()),
  },
  "documentos.reserveUpload": {
    kind: "action",
    run: async (d, _who, made) => {
      const reserved = (await fn(d, "documentos.reserveUpload")(reservation)) as {
        ok: boolean;
        data?: { fileId: string };
      };
      expect(reserved.ok).toBe(true);
      made.push(reserved.data!.fileId);
    },
  },
  "documentos.startUpload": {
    kind: "action",
    run: async (d, _who, made) => {
      const started = (await fn(d, "documentos.startUpload")(reservation)) as {
        ok: boolean;
        data?: { fileId: string };
      };
      expect(started.ok).toBe(true);
      made.push(started.data!.fileId);
    },
  },
  "documentos.finishUpload": {
    kind: "action",
    // A file that does not exist: the command refuses inside its one transaction and enqueues nothing.
    run: async (d) => {
      const finished = (await fn(d, "documentos.finishUpload")({ fileId: randomUUID() })) as {
        ok: boolean;
        code?: string;
      };
      expect(finished).toMatchObject({ ok: false, code: "file_not_found" });
    },
  },
};

function budgetOf(name: string, kind: Call["kind"]): number {
  return (
    budgets.trips.exceptions[name]?.transactions ??
    (kind === "loader" ? budgets.trips.perLoader : budgets.trips.perAction)
  );
}

describe.skipIf(!url)("the trips of each loader and action", () => {
  let admin: Sql;
  let db: typeof import("./db.ts");
  let doors: Doors;
  let who: Claims;
  const firms: string[] = [];
  const made: string[] = [];

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    db = await import("./db.ts");
    const storage = await import("./storage.ts");
    storage.replaceObjectStore(() => new FakeObjectStore({ maxBytes: 1024 }));
    doors = {};
    for (const domain of readdirSync(domainsRoot)) {
      const door = path.join(domainsRoot, domain, "index.ts");
      if (existsSync(door)) doors[domain] = (await import(door)) as Door;
    }
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    const [person] = await admin`select tests.person('viagens.a') as id`;
    const [firm] = await admin`select tests.firm('Escritório Viagens A', ${person!.id}) as id`;
    firms.push(firm!.id as string);
    const [row] = await admin`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person!.id}, now(), now(), 'aal1') returning id`;
    who = { sub: person!.id as string, role: "authenticated", aal: "aal1", session_id: row!.id as string };
    session.claims = who;
  });

  afterAll(async () => {
    const storage = await import("./storage.ts");
    storage.replaceObjectStore(null);
    session.claims = null;
    if (!admin) return;
    await admin`delete from ops.jobs where key = any(${made}::text[])`;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
    await admin.end({ timeout: 5 });
  });

  it("calls every function each domain's door exports, and nothing the doors do not have", () => {
    const exported = Object.entries(doors).flatMap(([domain, door]) =>
      Object.entries(door)
        // A view (a component, named in PascalCase) reads only what a loader gave it: the loaders are counted.
        .filter(([name, value]) => typeof value === "function" && /^[a-z]/u.test(name))
        .map(([name]) => `${domain}.${name}`),
    );
    expect(exported.length).toBeGreaterThan(0);
    expect(
      exported.filter((name) => !(name in CALLS)),
      "add the function to CALLS, with its budget",
    ).toEqual([]);
    expect(
      Object.keys(CALLS).filter((name) => !exported.includes(name)),
      "a call of a function no door has",
    ).toEqual([]);
    expect(
      Object.keys(budgets.trips.exceptions).filter((name) => !(name in CALLS)),
      "an exception for a function no door has",
    ).toEqual([]);
  });

  it.each(Object.keys(CALLS))("%s opens at most its budget of transactions", async (name) => {
    const call = CALLS[name]!;
    const { transactions } = await db.counted(() => call.run(doors, who, made));
    expect(transactions).toBeGreaterThan(0);
    expect(transactions).toBeLessThanOrEqual(budgetOf(name, call.kind));
  });

  it("counts every transaction of the work it wraps, and none outside it", async () => {
    const { transactions } = await db.counted(async () => {
      await fn(doors, "plataforma.readFrame")(who);
      await fn(doors, "plataforma.readMarks")(who);
    });
    expect(transactions).toBe(2);
    const outside = await db.counted(async () => {});
    expect(outside.transactions).toBe(0);
  });
});
