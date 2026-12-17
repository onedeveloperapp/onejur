// The calls of the lawyer's extension, through the app's own code against the embedded database and the worker (parity
// TB-098 to TB-101): the lawyer asks the code, the extension links with it and holds a token; it sees the batch the
// lawyer approved for it, takes it under a number, gets the lawsuit with its facts by name and short links to its
// files, asks a court's screen to be read (the worker answers, the stand-in court's planner outside production) and
// says it held the summary. An invented firm, lawyer and client. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "../../infra/db.ts";
import { replaceObjectStore } from "../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../infra/worker/runtime.ts";
import { handlers } from "./work/handlers.ts";
import { kinds } from "./work/kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the lawyer's extension", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];
  const store = new FakeObjectStore();

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    replaceObjectStore(() => store);
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceObjectStore(null);
    await admin`delete from ops.jobs where kind like 'filing.%'`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  it("links, sees the batch, takes it, gets the lawsuit and has a screen read", async () => {
    const db = await import("../../infra/db.ts");
    const { handleExtensionCall } = await import("./extension-api.ts");
    const [person] = await admin<{ id: string }[]>`select tests.person('extensao.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Extensão A', ${person!.id}) as id`;
    const [sess] = await admin<{ id: string }[]>`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person!.id}, now(), now(), 'aal2') returning id`;
    const claims: Claims = { sub: person!.id, role: "authenticated", aal: "aal2", session_id: sess!.id };
    await admin`delete from ref.screen_maps where system_key = 'projudi-tjgo'`;
    // The firm allows the extension (none automated before it says its ways), and the lawyer chose it.
    await admin`insert into filing.firm_settings (org_id, ways, decided_by, decided_at)
      values (${firm!.id}, array['extension', 'hand'], ${person!.id}, now())`;
    await admin`insert into filing.lawyer_ways (user_id, org_id, system_key, way)
      values (${person!.id}, ${firm!.id}, 'TJGO:projudi', 'extension')`;

    running.push(
      await startWorker({
        process: "t-extensao",
        lanes: ["ai-interactive"],
        kinds: kinds
          .filter((k) => k.kind === "filing.screen_plan")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );

    // The lawyer asks the code in OneJur; the extension links with it.
    const { hashOf, mintLinkCode } = await import("./extension-tokens.ts");
    const code = mintLinkCode();
    await db.write(claims, (tx) => tx`select api.extension_link_begin(${hashOf(code)})`);
    const linked = await handleExtensionCall({
      method: "POST",
      path: ["vincular"],
      authorization: null,
      version: "0.7.0",
      body: { code: code.toLowerCase(), label: "Chrome" },
    });
    expect(linked.status).toBe(200);
    const token = linked.body.token as string;
    expect(token).toMatch(/^onex_/u);
    const call = (method: "GET" | "POST", path: string[], body: Record<string, unknown> | null = {}) =>
      handleExtensionCall({ method, path, authorization: `Bearer ${token}`, version: "0.7.0", body });
    expect(
      (
        await handleExtensionCall({
          method: "POST",
          path: ["vincular"],
          authorization: null,
          version: null,
          body: { code },
        })
      ).status,
    ).toBe(400);

    // A lawsuit ready, approved for the extension.
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
      values (${firm!.id}, ${opened!.id}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now()) returning id`;
    await admin`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${firm!.id}, ${person!.id})`;
    const [file] = await admin<{ id: string; path: string }[]>`
      insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
      select ${firm!.id}::uuid, 'firm-files', 'org/' || ${firm!.id} || '/filing_package/' || g, 'filing_package',
             '01-peticao-inicial.pdf', 'application/pdf', 10, repeat('a', 64), 'stored', 1, now(), now()
      from gen_random_uuid() g returning id, path`;
    store.place(file!.path, new Uint8Array(10), "application/pdf");
    const [pkg] = await admin<{ id: string }[]>`
      insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
      values (${firm!.id}, ${lawsuit!.id}, ${opened!.id}, 'projudi', 'built', private.lawsuit_fingerprint(${lawsuit!.id}),
        now(), 'protocolo-segura-v1') returning id`;
    await admin`insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
      values (${pkg!.id}, ${firm!.id}, 1, 'petition', 'Petição inicial', '01-peticao-inicial.pdf', 'piece:x', ${file!.id}, 10)`;
    const { result: batch } = await db.write(claims, async (tx) => {
      const [row] = await tx<{ b: string }[]>`select api.batch_approve('TJGO', 'projudi', ${[pkg!.id]}::uuid[]) as b`;
      return row!.b;
    });

    const situation = await call("GET", ["situacao"], null);
    expect(situation.status).toBe(200);
    expect((situation.body.batches as { id: string }[]).map((b) => b.id)).toEqual([batch]);
    const started = await call("POST", ["lotes", batch, "iniciar"]);
    expect(started.body).toMatchObject({ ok: true, claim: 1, learning: true });
    const next = await call("POST", ["lotes", batch, "proximo"], { claim: 1 });
    const filing = next.body.filing as {
      id: string;
      claim: number;
      files: { url: string }[];
      facts: { values: object };
    };
    expect(filing.files).toHaveLength(1);
    expect(filing.files[0]!.url).toMatch(/^https?:/u);
    expect(filing.facts.values).toMatchObject({ "processo.comarca": "Anápolis" });

    // A court's screen is read by the worker; the stand-in's planner knows none but its own screens.
    const screen = [
      {
        system: null,
        host: "localhost",
        path: "/",
        params: {},
        title: "Outra tela",
        headings: ["Outra tela"],
        fields: [],
        tables: [],
        capturedAt: new Date().toISOString(),
      },
    ];
    const read = await call("POST", ["envios", filing.id, "tela"], { claim: filing.claim, screen, done: [], path: [] });
    expect(read.body).toEqual({ ok: true, plan: null });
    const held = await call("POST", ["envios", filing.id, "segurar"], { claim: filing.claim });
    expect(held.body).toMatchObject({ ok: true, code: "confirming" });
    const other = await handleExtensionCall({
      method: "GET",
      path: ["situacao"],
      authorization: `Bearer onex_${"x".repeat(43)}`,
      version: null,
      body: null,
    });
    expect(other.status).toBe(401);
  }, 90_000);
});
