// The work of the firm's site against the embedded database (parity MK-055 to MK-061): a site asked to be built has its
// map drawn from the firm's facts and each page written by the AI (the stand-in answering here), read by the OAB's rule
// and kept; the version a person published is built into one ZIP of the firm, kept and measured; the server with the
// edge's folder opens it and points the site's name at it; the firm's own domain is read in the DNS, goes live, tells
// who gave it, and the site is built again with it as its address; an article is written and waits for its lawyer.
// Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { mkdtemp, readFile, readlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { unzipFiles } from "@onejur/documents/zip";
import { FakeDnsReader, FakePageFetcher, FakeSpeedProvider } from "@onejur/presence/fake";
import { FakeObjectStore } from "@onejur/storage/fake";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { replacePresenceReaders } from "../../../infra/presence.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const SITE_KINDS = kinds.filter((k) => k.kind.startsWith("site."));

/** What the stand-in writes: a page, a section or an article, by the schema it was asked. */
function answer(output: { schema: unknown }) {
  const properties = (output.schema as { properties?: Record<string, unknown> }).properties ?? {};
  if ("titulo_da_pagina" in properties) {
    return {
      titulo: "",
      descricao: "",
      titulo_da_pagina: "Como o escritório atende",
      abertura: "O atendimento começa pelo WhatsApp do escritório.",
      resumo: "Atendimento pelo WhatsApp.",
      blocos: [
        {
          tipo: "passos",
          titulo: "Como funciona",
          paragrafos: [],
          passos: [
            { titulo: "Primeiro contato", texto: "A pessoa conta o caso pelo WhatsApp." },
            { titulo: "Documentos", texto: "O escritório diz o que separar." },
          ],
          perguntas: [],
        },
      ],
    };
  }
  if ("secoes" in properties) {
    return {
      titulo: "Quanto tempo leva uma ação de consumo",
      descricao: "O tempo depende do caso e do juizado.",
      resposta: "O tempo depende do caso, do juizado e do que cada parte pede ao longo do processo.",
      secoes: [{ pergunta: "E o recurso", resposta: "O recurso leva mais tempo." }],
      fontes: [{ nome: "Lei 9.099/1995", data: "1995-09-26" }],
    };
  }
  return {};
}

describe.skipIf(!url)("the work of the firm's site", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let root: string;
  let platformBefore: unknown;
  const running: RunningWorker[] = [];
  const firms: string[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    root = await mkdtemp(path.join(tmpdir(), "onejur-sites-"));
    const [setting] = await admin<{ value: unknown }[]>`select value from ref.settings where key = 'site_domain'`;
    platformBefore = setting?.value ?? { host: null };
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    setAiProviders(null);
    replaceObjectStore(null);
    replacePresenceReaders(null);
    delete process.env.SITES_ROOT;
    await admin`delete from ops.jobs where kind like 'site.%' and (org_id = any(${firms}::uuid[]) or org_id is null)`;
  });

  afterAll(async () => {
    await admin`update ref.settings set value = ${admin.json(platformBefore as never)} where key = 'site_domain'`;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from ops.audit_events where org_id = any(${firms}::uuid[])`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
    await rm(root, { recursive: true, force: true });
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 20_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function worker() {
    forgetVersions();
    setAiProviders(() => new FakeChatProvider("anthropic", answer));
    running.push(
      await startWorker({
        process: "t-site",
        lanes: [...new Set(SITE_KINDS.map((k) => k.lane))],
        kinds: SITE_KINDS.map((declared) => ({ ...declared, backoffSeconds: [1], handler: handlers[declared.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /** A firm with an area, a partner who said yes to appear, and its site asked to be built. */
  async function firm(name: string) {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`site.${name}`}) as id`;
    const [org] = await admin<{ id: string }[]>`select tests.firm(${`Prado Advocacia ${name}`}, ${person!.id}) as id`;
    firms.push(org!.id);
    await admin`
      insert into core.firm_areas (org_id, law_area, name, source)
      values (${org!.id}, 'consumidor', 'Direito do Consumidor', 'person')`;
    await admin`
      insert into site.site_members (org_id, user_id, title, agreed_text, agreed_at)
      values (${org!.id}, ${person!.id}, 'Sócia',
              'Concordo em aparecer no site do escritório com o meu nome e a minha inscrição.', now())`;
    await admin`
      insert into site.sites (org_id, subdomain, stage, note, build_asked_at, build_asked_by)
      values (${org!.id}, ${`prado-${name}`}, 'writing', 'Atendemos aos sábados.', now(), ${person!.id})`;
    return { org: org!.id, person: person!.id, subdomain: `prado-${name}` };
  }

  it("draws the map, writes the pages, builds what was published, serves it, and takes the firm's domain", async () => {
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    process.env.SITES_ROOT = root;
    const c = await firm("a");
    await worker();
    await admin`select private.enqueue('site.map_sync', ${c.org}, ${c.org}::uuid)`;

    // The map, and every page OneJur writes written; the site is assembled.
    const pages = await until(
      () => admin<{ key: string; state: string; findings: unknown[] }[]>`
        select key, content_state as state, findings from site.site_pages where org_id = ${c.org} order by key`,
      (rows) => rows.length > 0 && rows.every((row) => row.state === "written"),
    );
    expect(pages.map((row) => row.key)).toEqual(expect.arrayContaining(["contato", "equipe", "inicio", "privacidade"]));
    expect(pages.some((row) => row.key.startsWith("area-"))).toBe(true);
    expect(pages.every((row) => row.state === "written" && row.findings.length === 0)).toBe(true);
    const [site] = await admin<{ stage: string; map_facts: string | null }[]>`
      select stage, map_facts from site.sites where org_id = ${c.org}`;
    expect(site!.stage).toBe("assembled");
    expect(site!.map_facts).toMatch(/^[0-9a-f]{32}$/u);

    // Published, once the platform's domain is given: one ZIP of the firm, kept and measured.
    await admin`update ref.settings set value = '{"host": "sites.onejur.test"}'::jsonb where key = 'site_domain'`;
    await admin`update site.sites set publish_asked_version = 1, publish_asked_by = ${c.person} where org_id = ${c.org}`;
    await admin`select private.enqueue('site.build', ${c.org}, ${c.org}::uuid)`;
    const built = await until(
      async () => {
        const [row] = await admin<{ published: number; synced: number }[]>`
          select published_version as published, synced_version as synced from site.sites where org_id = ${c.org}`;
        return row!;
      },
      (row) => row.synced === 1,
    );
    expect(built).toEqual({ published: 1, synced: 1 });
    const [build] = await admin<{ origin: string; count: number; path: string; state: string; sha: string | null }[]>`
      select b.origin, b.file_count as count, f.path, f.state, f.sha256 as sha
      from site.site_builds b join docs.files f on f.id = b.file_id where b.org_id = ${c.org} and b.version = 1`;
    expect(build).toMatchObject({ origin: `https://${c.subdomain}.sites.onejur.test`, state: "stored" });
    expect(build!.sha).not.toBeNull();
    const kept = await store.read(build!.path);
    if (!kept.ok) throw new Error("zip not kept");
    const names = unzipFiles(kept.bytes).map((file) => file.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "index.html",
        "contato/index.html",
        "privacidade/index.html",
        "sitemap.xml",
        "robots.txt",
      ]),
    );
    expect(names).toHaveLength(build!.count);

    // The server opened it under the site's name.
    const served = path.join(root, "hosts", `${c.subdomain}.sites.onejur.test`);
    expect(await readlink(served)).toBe(path.join(root, "builds", c.org, "1"));
    expect(await readFile(path.join(served, "index.html"), "utf8")).toContain("Como o escritório atende");

    // The firm's own domain: read in the DNS, live once the site answers by it, who gave it told, and the site built
    // again with it as its address.
    replacePresenceReaders({
      dns: new FakeDnsReader({
        "www.prado-a.test": { cname: [`${c.subdomain}.sites.onejur.test`] },
        "prado-a.test": { ns: ["a.dns.br"], mx: [{ exchange: "mx.prado-a.test", priority: 10 }] },
      }),
      fetcher: new FakePageFetcher({ "https://www.prado-a.test/": { status: 200, body: "<h1>Prado</h1>" } }),
      speed: new FakeSpeedProvider(),
    });
    const [domain] = await admin<{ id: string }[]>`
      insert into site.site_domains (org_id, host, state, next_check_at, created_by)
      values (${c.org}, 'www.prado-a.test', 'waiting', now(), ${c.person}) returning id`;
    await admin`select private.enqueue('site.domain_check', ${domain!.id}, ${c.org}::uuid)`;
    const live = await until(
      async () => {
        const [row] = await admin<{ state: string; provider: string | null; mx: string[] | null; version: number }[]>`
          select d.state, d.dns_provider as provider, d.mx_before as mx, s.published_version as version
          from site.site_domains d join site.sites s on s.org_id = d.org_id where d.id = ${domain!.id}`;
        return row!;
      },
      (row) => row.state === "live" && row.version === 2,
    );
    expect(live).toEqual({ state: "live", provider: "Registro.br", mx: ["mx.prado-a.test"], version: 2 });
    const [second] = await admin<{ origin: string }[]>`
      select origin from site.site_builds where org_id = ${c.org} and version = 2`;
    expect(second!.origin).toBe("https://www.prado-a.test");
    const bells = await admin<{ key: string }[]>`
      select message_key as key from msg.notifications where org_id = ${c.org} and user_id = ${c.person}`;
    expect(bells.map((row) => row.key)).toContain("marketing.bell_site_domain_live");

    // OneJur's work is on its ledger.
    const ledger = await admin<{ kind: string }[]>`
      select distinct kind from ops.work_ledger where org_id = ${c.org} order by kind`;
    expect(ledger.map((row) => row.kind)).toEqual(["site.built", "site.domain_pointed", "site.page_written"]);
  });

  it("writes an article and gives it to the lawyer who signs", async () => {
    const c = await firm("b");
    const [area] = await admin<{ id: string }[]>`select id from core.firm_areas where org_id = ${c.org}`;
    const [article] = await admin<{ id: string }[]>`
      insert into site.site_articles (org_id, area_id, topic_key, question, asked, author_id, created_by)
      values (${c.org}, ${area!.id}, 'tempo-de-acao', 'Quanto tempo leva uma ação de consumo', 4, ${c.person},
              ${c.person}) returning id`;
    await worker();
    await admin`select private.enqueue('site.article_write', ${article!.id}, ${c.org}::uuid)`;
    const written = await until(
      async () => {
        const [row] = await admin<{ state: string; slug: string | null; sources: unknown[] }[]>`
          select state, slug, sources from site.site_articles where id = ${article!.id}`;
        return row!;
      },
      (row) => row.state === "waiting",
    );
    expect(written).toEqual({
      state: "waiting",
      slug: "quanto-tempo-leva-uma-acao-de-consumo",
      sources: [{ name: "Lei 9.099/1995", date: "1995-09-26" }],
    });
    const bells = await admin<{ key: string }[]>`
      select message_key as key from msg.notifications where org_id = ${c.org} and user_id = ${c.person}`;
    expect(bells.map((row) => row.key)).toContain("marketing.bell_site_article");
  });
});
