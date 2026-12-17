import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { gzipSync } from "node:zlib";

import {
  FakeDnsReader,
  FakePageFetcher,
  FakeSpeedProvider,
  type FakeResponse,
  type FakeZone,
  responseOf,
} from "./fake.ts";
import { NodeDnsReader, type DnsResolverLike } from "./providers/dns.ts";
import { HttpPageFetcher, USER_AGENT } from "./providers/http.ts";
import { PAGESPEED_ENDPOINT, PageSpeedProvider } from "./providers/pagespeed.ts";
import type { ResolvedAddress } from "./ssrf.ts";
import {
  type DnsReader,
  DnsUnavailableError,
  InvalidHostError,
  type PageFetcher,
  type SpeedMeasured,
  type SpeedProvider,
} from "./types.ts";

/**
 * What any implementation must do. The page fetcher runs against the fake and
 * against the real one reading the same invented site through an injected
 * fetch and lookup; the speed provider against the fake and against the
 * PageSpeed provider answering a recorded response; the DNS reader against
 * the fake and against node's reader with a scripted resolver. Nothing here
 * touches the network.
 */

const ORIGIN = "https://www.escritorio-exemplo.test";
const PUBLIC: ResolvedAddress[] = [{ address: "203.0.113.10", family: 4 }];

// ---------- The page fetcher ----------

const big = "a".repeat(2 * 1024 * 1024 + 500);
const latin1 = Uint8Array.from([0x3c, 0x70, 0x3e, 0x41, 0xe7, 0xe3, 0x6f, 0x3c, 0x2f, 0x70, 0x3e]); // <p>Ação</p> in ISO-8859-1

const SITE: Record<string, FakeResponse> = {
  [`${ORIGIN}/`]: {
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noarchive" },
    body: "<!doctype html><title>Escritório Exemplo</title><h1>Início</h1>",
  },
  [`${ORIGIN}/antigo`]: { redirect: "/meio" },
  [`${ORIGIN}/meio`]: { status: 302, redirect: `${ORIGIN}/novo` },
  [`${ORIGIN}/novo`]: { body: "<h1>Novo</h1>" },
  [`${ORIGIN}/volta-a`]: { redirect: "/volta-b" },
  [`${ORIGIN}/volta-b`]: { redirect: "/volta-a" },
  ...Object.fromEntries(
    Array.from({ length: 6 }, (_, i) => [
      `${ORIGIN}/cinco-${i}`,
      i < 5 ? { redirect: `/cinco-${i + 1}` } : { body: "fim" },
    ]),
  ),
  ...Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [
      `${ORIGIN}/seis-${i}`,
      i < 6 ? { redirect: `/seis-${i + 1}` } : { body: "fim" },
    ]),
  ),
  [`${ORIGIN}/sumiu`]: { status: 404, body: "<h1>Não encontrada</h1>" },
  [`${ORIGIN}/grande`]: { headers: { "content-type": "text/plain" }, body: big },
  [`${ORIGIN}/latin`]: { headers: { "content-type": "text/html; charset=iso-8859-1" }, body: latin1 },
  [`${ORIGIN}/sitemap.xml.gz`]: {
    headers: { "content-type": "application/gzip" },
    body: new Uint8Array(gzipSync(`<urlset><url><loc>${ORIGIN}/</loc></url></urlset>`)),
  },
  [`${ORIGIN}/metadados`]: { status: 302, redirect: "http://169.254.169.254/latest/meta-data/" },
  [`${ORIGIN}/ftp`]: { redirect: "ftp://arquivos.escritorio-exemplo.test/" },
  [`${ORIGIN}/sem-rede`]: { error: "refused" },
  ["https://nao-existe.escritorio-exemplo.test/"]: { error: "dns" },
};

type Made = { fetcher: PageFetcher; requests: () => string[] };

/** A fetch that answers the site as a server would, without following redirects, and records what it was asked. */
function siteFetch(site: Record<string, FakeResponse>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const run = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    const entry = site[url] ?? site[new URL(url).href] ?? { status: 404, body: "" };
    return responseOf(entry);
  }) as typeof fetch;
  return { run, calls };
}

function pageFetcherContract(name: string, make: (site: Record<string, FakeResponse>) => Made) {
  describe(`page fetcher contract: ${name}`, () => {
    it("reads a page: its status, final address, headers in lower case, content type and body", async () => {
      const { fetcher } = make(SITE);
      const page = await fetcher.fetch(`${ORIGIN}/`);
      assert.equal(page.error, null);
      assert.equal(page.status, 200);
      assert.equal(page.finalUrl, `${ORIGIN}/`);
      assert.deepEqual(page.redirects, []);
      assert.equal(page.headers["x-robots-tag"], "noarchive");
      assert.equal(page.contentType, "text/html; charset=utf-8");
      assert.match(page.body ?? "", /<title>Escritório Exemplo<\/title>/);
      assert.equal(page.truncated, false);
    });

    it("follows redirects by hand and records each hop, up to five", async () => {
      const { fetcher } = make(SITE);
      const moved = await fetcher.fetch(`${ORIGIN}/antigo`);
      assert.equal(moved.finalUrl, `${ORIGIN}/novo`);
      assert.deepEqual(moved.redirects, [
        { url: `${ORIGIN}/antigo`, status: 301, location: `${ORIGIN}/meio` },
        { url: `${ORIGIN}/meio`, status: 302, location: `${ORIGIN}/novo` },
      ]);
      const five = await fetcher.fetch(`${ORIGIN}/cinco-0`);
      assert.equal(five.error, null);
      assert.equal(five.redirects.length, 5);
      assert.equal(five.body, "fim");
    });

    it("stops past five redirects, or fewer when asked, and at a loop", async () => {
      const { fetcher } = make(SITE);
      const six = await fetcher.fetch(`${ORIGIN}/seis-0`);
      assert.equal(six.error?.code, "too_many_redirects");
      assert.equal(six.redirects.length, 6);
      assert.equal(six.body, null);
      const one = await fetcher.fetch(`${ORIGIN}/antigo`, { maxRedirects: 1 });
      assert.equal(one.error?.code, "too_many_redirects");
      assert.equal(one.redirects[0]!.location, `${ORIGIN}/meio`, "the first hop is still recorded");
      const loop = await fetcher.fetch(`${ORIGIN}/volta-a`);
      assert.equal(loop.error?.code, "redirect_loop");
    });

    it("answers an error status with its body, as an answer and not a failure", async () => {
      const { fetcher } = make(SITE);
      const missing = await fetcher.fetch(`${ORIGIN}/sumiu`);
      assert.equal(missing.error, null);
      assert.equal(missing.status, 404);
      assert.match(missing.body ?? "", /Não encontrada/);
    });

    it("cuts the body at 2 MB, or less when asked, and says so", async () => {
      const { fetcher } = make(SITE);
      const cut = await fetcher.fetch(`${ORIGIN}/grande`);
      assert.equal(cut.truncated, true);
      assert.equal(cut.body?.length, 2 * 1024 * 1024);
      const small = await fetcher.fetch(`${ORIGIN}/grande`, { maxBytes: 1000 });
      assert.equal(small.body?.length, 1000);
      const more = await fetcher.fetch(`${ORIGIN}/grande`, { maxBytes: 10 * 1024 * 1024 });
      assert.equal(more.body?.length, 2 * 1024 * 1024, "never past 2 MB");
    });

    it("decodes the body by its charset, and unpacks a gzip file when asked", async () => {
      const { fetcher } = make(SITE);
      assert.equal((await fetcher.fetch(`${ORIGIN}/latin`)).body, "<p>Ação</p>");
      const packed = await fetcher.fetch(`${ORIGIN}/sitemap.xml.gz`, { gzip: true });
      assert.equal(packed.error, null);
      assert.match(packed.body ?? "", /^<urlset>/);
    });

    it("refuses another scheme, an internal IP literal and localhost, before asking, at the start or at a redirect", async () => {
      const { fetcher, requests } = make(SITE);
      for (const url of [
        "http://127.0.0.1/",
        "http://[::1]/",
        "http://10.0.0.1/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://0x7f.1/",
        "http://localhost:3000/",
        "http://painel.localhost/",
      ]) {
        const refused = await fetcher.fetch(url);
        assert.equal(refused.error?.code, "blocked_address", url);
        assert.equal(refused.status, null);
      }
      assert.equal((await fetcher.fetch("ftp://arquivos.escritorio-exemplo.test/")).error?.code, "not_http");
      assert.equal((await fetcher.fetch("file:///etc/passwd")).error?.code, "not_http");
      assert.equal((await fetcher.fetch("não é endereço")).error?.code, "invalid_url");
      assert.deepEqual(requests(), [], "nothing was asked of anybody");

      const metadata = await fetcher.fetch(`${ORIGIN}/metadados`);
      assert.equal(metadata.error?.code, "blocked_address");
      assert.deepEqual(metadata.redirects, [
        { url: `${ORIGIN}/metadados`, status: 302, location: "http://169.254.169.254/latest/meta-data/" },
      ]);
      assert.equal((await fetcher.fetch(`${ORIGIN}/ftp`)).error?.code, "not_http");
      assert.ok(!requests().some((url) => url.includes("169.254")), "the internal address was never asked");
    });

    it("a network failure is an answer, not an exception, and its message never carries the address", async () => {
      const { fetcher } = make(SITE);
      const refused = await fetcher.fetch(`${ORIGIN}/sem-rede`);
      assert.equal(refused.error?.code, "refused");
      assert.equal(refused.status, null);
      const unknown = await fetcher.fetch("https://nao-existe.escritorio-exemplo.test/");
      assert.equal(unknown.error?.code, "dns");
      for (const failed of [refused, unknown]) assert.ok(!failed.error?.message.includes("escritorio-exemplo"));
    });
  });
}

pageFetcherContract("fake", (site) => {
  const fetcher = new FakePageFetcher(site);
  return { fetcher, requests: () => fetcher.requests };
});

pageFetcherContract("http", (site) => {
  const network = siteFetch(site);
  const fetcher = new HttpPageFetcher({
    fetch: network.run,
    lookup: async (host) => {
      if (host.startsWith("nao-existe.")) throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
      return PUBLIC;
    },
  });
  return { fetcher, requests: () => network.calls.map((call) => call.url) };
});

describe("the http fetcher", () => {
  it("sends OneJur's user agent, never follows a redirect by itself and sends no credentials", async () => {
    const network = siteFetch(SITE);
    await new HttpPageFetcher({ fetch: network.run, lookup: async () => PUBLIC }).fetch(`${ORIGIN}/antigo`);
    assert.equal(network.calls.length, 3);
    for (const { init } of network.calls) {
      const headers = init.headers as Record<string, string>;
      assert.equal(headers["user-agent"], USER_AGENT);
      assert.equal(USER_AGENT, "OneJur-diagnostico-de-site/1.0");
      assert.match(headers.accept ?? "", /text\/html/);
      assert.equal(init.redirect, "manual");
      assert.equal(init.credentials, "omit");
      assert.ok(init.signal instanceof AbortSignal);
    }
  });

  it("refuses a name that resolves to an internal address before asking it, and checks every hop again", async () => {
    const network = siteFetch({
      ...SITE,
      [`${ORIGIN}/para-dentro`]: { redirect: "https://interno.escritorio-exemplo.test/painel" },
    });
    const asked: string[] = [];
    const fetcher = new HttpPageFetcher({
      fetch: network.run,
      lookup: async (host) => {
        asked.push(host);
        if (host === "interno.escritorio-exemplo.test") return [{ address: "10.20.30.40", family: 4 }];
        if (host === "misto.escritorio-exemplo.test") return [...PUBLIC, { address: "fd00::1", family: 6 }];
        if (host === "vazio.escritorio-exemplo.test") return [];
        return PUBLIC;
      },
    });
    assert.equal((await fetcher.fetch("https://interno.escritorio-exemplo.test/")).error?.code, "blocked_address");
    assert.equal(
      (await fetcher.fetch("https://misto.escritorio-exemplo.test/")).error?.code,
      "blocked_address",
      "one internal address among public ones refuses the name",
    );
    assert.equal((await fetcher.fetch("https://vazio.escritorio-exemplo.test/")).error?.code, "dns");
    const inward = await fetcher.fetch(`${ORIGIN}/para-dentro`);
    assert.equal(inward.error?.code, "blocked_address");
    assert.equal(inward.redirects.length, 1);
    assert.deepEqual(
      network.calls.map((call) => call.url),
      [`${ORIGIN}/para-dentro`],
      "only the public hop was asked",
    );
    assert.deepEqual(
      asked.slice(-2),
      ["www.escritorio-exemplo.test", "interno.escritorio-exemplo.test"],
      "the redirect's host was resolved again",
    );
  });

  it("refuses an address with a user and password in it", async () => {
    const fetcher = new HttpPageFetcher({ fetch: siteFetch(SITE).run, lookup: async () => PUBLIC });
    const refused = await fetcher.fetch("https://usuario:senha@www.escritorio-exemplo.test/");
    assert.equal(refused.error?.code, "invalid_url");
    assert.ok(!refused.error?.message.includes("senha@"));
  });

  it("stops the whole chain at its deadline", async () => {
    const hanging = ((_: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
        );
      })) as typeof fetch;
    const started = Date.now();
    const slow = await new HttpPageFetcher({ fetch: hanging, lookup: async () => PUBLIC, timeoutMs: 50 }).fetch(
      `${ORIGIN}/`,
    );
    assert.equal(slow.error?.code, "timeout");
    assert.ok(Date.now() - started < 2000);
  });

  it("the pinned transport refuses an internal answer at the connection itself (DNS rebinding), without connecting", async () => {
    let calls = 0;
    // the check sees a public address; the connection, asked a moment later, gets the server's own
    const rebinding = async (): Promise<ResolvedAddress[]> =>
      ++calls === 1 ? PUBLIC : [{ address: "127.0.0.1", family: 4 }];
    const fetcher = new HttpPageFetcher({ lookup: rebinding, timeoutMs: 2000 });
    const page = await fetcher.fetch("http://muda.escritorio-exemplo.test/");
    assert.equal(page.error?.code, "blocked_address");
    assert.equal(calls, 2, "the name was resolved again at the connection");
  });
});

// ---------- The speed provider ----------

const RECORDED = JSON.parse(
  readFileSync(new URL("./fixtures/pagespeed-mobile.json", import.meta.url), "utf8"),
) as Record<string, unknown>;
const PAGE = `${ORIGIN}/`;
const KEY = "chave-de-teste-123";

/** What any provider must answer for the recorded measurement of the home page on the phone. */
const EXPECTED: SpeedMeasured = {
  outcome: "measured",
  url: PAGE,
  strategy: "mobile",
  analyzedAt: "2026-12-04T13:20:11.512Z",
  fieldSource: "page",
  field: { lcpMs: 3100, inpMs: 180, cls: 0.04 },
  lab: {
    performanceScore: 58,
    lcp: { value: 4210.7, score: 42 },
    cls: { value: 0.012, score: 100 },
    tbt: { value: 230, score: 83 },
    fcp: { value: 2480.4, score: 61 },
    error: null,
    lighthouseVersion: "12.8.2",
  },
  opportunities: [
    {
      id: "render-blocking-insight",
      title: "Solicitações de bloqueio de renderização",
      savings: { LCP: 750, FCP: 750 },
    },
    { id: "image-delivery-insight", title: "Melhore a entrega de imagens.", savings: { LCP: 450 } },
    { id: "unused-javascript", title: "Reduza o JavaScript não usado, 120 KiB", savings: { LCP: 300 } },
    { id: "layout-shifts", title: "Evite grandes mudanças de layout", savings: { CLS: 0.01 } },
  ],
  accessibility: {
    score: 81,
    failed: [
      { id: "image-alt", title: "Os elementos de imagem não têm atributos [alt]", items: 3 },
      {
        id: "color-contrast",
        title: "As cores de primeiro e segundo plano não têm uma taxa de contraste suficiente.",
        items: 1,
      },
      { id: "link-name", title: "Os links não têm um nome compreensível", items: 2 },
    ],
  },
};

type SpeedScenario = "measured" | "limit" | "page_error";

const QUOTA = {
  error: {
    code: 429,
    message: "Quota exceeded for quota metric 'Queries' and limit 'Queries per day'",
    errors: [{ reason: "rateLimitExceeded" }],
    status: "RESOURCE_EXHAUSTED",
  },
};
const LIGHTHOUSE_FAILED = {
  error: {
    code: 500,
    message:
      "Lighthouse returned error: FAILED_DOCUMENT_REQUEST. Lighthouse was unable to reliably load the page you requested.",
  },
};

function pagespeedAnswering(reply: (url: URL) => { status: number; body: unknown } | "hang") {
  const calls: URL[] = [];
  const run = ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url);
    const answer = reply(url);
    if (answer === "hang") {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
        );
      });
    }
    const text = typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body);
    return Promise.resolve(
      new Response(text, { status: answer.status, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;
  return { run, calls };
}

function speedContract(name: string, make: (scenario: SpeedScenario) => SpeedProvider) {
  describe(`speed provider contract: ${name}`, () => {
    it("reads the field data with whose it is, the lab test, what it points to and the failed accessibility audits", async () => {
      const measured = await make("measured").measure(PAGE, "mobile");
      assert.deepEqual(measured, EXPECTED);
    });

    it("says when the vendor's limit refuses the test, without throwing", async () => {
      const limited = await make("limit").measure(PAGE, "mobile");
      assert.equal(limited.outcome, "limit");
      assert.equal(limited.url, PAGE);
      assert.equal(limited.strategy, "mobile");
    });

    it("says when the page could not be measured, without throwing", async () => {
      const failed = await make("page_error").measure(PAGE, "desktop");
      assert.equal(failed.outcome, "error");
      if (failed.outcome !== "error") return;
      assert.equal(failed.reason, "page_error");
      assert.equal(failed.strategy, "desktop");
    });
  });
}

speedContract("fake", (scenario) =>
  scenario === "measured"
    ? new FakeSpeedProvider({ [`mobile ${PAGE}`]: EXPECTED })
    : scenario === "limit"
      ? new FakeSpeedProvider({}, { limitAfter: 0 })
      : new FakeSpeedProvider(),
);

speedContract("pagespeed", (scenario) => {
  const api = pagespeedAnswering(() =>
    scenario === "measured"
      ? { status: 200, body: RECORDED }
      : scenario === "limit"
        ? { status: 429, body: QUOTA }
        : { status: 500, body: LIGHTHOUSE_FAILED },
  );
  return new PageSpeedProvider({ fetch: api.run });
});

describe("the PageSpeed provider", () => {
  it("asks for the page, the strategy, both categories and pt-BR, and sends the key only when there is one", async () => {
    const api = pagespeedAnswering(() => ({ status: 200, body: RECORDED }));
    await new PageSpeedProvider({ fetch: api.run, apiKey: KEY }).measure(PAGE, "mobile");
    await new PageSpeedProvider({ fetch: api.run }).measure(PAGE, "desktop");
    const [withKey, without] = api.calls as [URL, URL];
    assert.equal(`${withKey.origin}${withKey.pathname}`, PAGESPEED_ENDPOINT);
    assert.equal(withKey.searchParams.get("url"), PAGE);
    assert.equal(withKey.searchParams.get("strategy"), "MOBILE");
    assert.deepEqual(withKey.searchParams.getAll("category"), ["PERFORMANCE", "ACCESSIBILITY"]);
    assert.equal(withKey.searchParams.get("locale"), "pt-BR");
    assert.equal(withKey.searchParams.get("key"), KEY);
    assert.equal(without.searchParams.get("strategy"), "DESKTOP");
    assert.equal(without.searchParams.has("key"), false);
  });

  it("uses the origin's data when the page has too few visits, and the lab alone when neither has any", async () => {
    const page = RECORDED.loadingExperience as Record<string, unknown>;
    const origin = RECORDED.originLoadingExperience as Record<string, unknown>;
    const fallback = { ...RECORDED, loadingExperience: { ...origin, origin_fallback: true } };
    const answer = (body: unknown) =>
      new PageSpeedProvider({ fetch: pagespeedAnswering(() => ({ status: 200, body })).run }).measure(PAGE, "mobile");
    const viaFallback = (await answer(fallback)) as SpeedMeasured;
    assert.equal(viaFallback.fieldSource, "origin");
    assert.deepEqual(viaFallback.field, { lcpMs: 2900, inpMs: 210, cls: 0.06 });
    const noPageData = (await answer({
      ...RECORDED,
      loadingExperience: { id: page.id, initial_url: page.initial_url },
    })) as SpeedMeasured;
    assert.equal(noPageData.fieldSource, "origin");
    const labOnly = (await answer({
      ...RECORDED,
      loadingExperience: { initial_url: page.initial_url },
      originLoadingExperience: { initial_url: page.initial_url },
    })) as SpeedMeasured;
    assert.equal(labOnly.fieldSource, "lab_only");
    assert.equal(labOnly.field, null);
    assert.equal(labOnly.lab?.performanceScore, 58);
  });

  it("keeps the lab test's own error in plain words", async () => {
    const lighthouse = {
      lighthouseVersion: "12.8.2",
      runtimeError: {
        code: "FAILED_DOCUMENT_REQUEST",
        message: "Lighthouse was unable to reliably load the page you requested!",
      },
      audits: {},
      categories: {},
    };
    const api = pagespeedAnswering(() => ({ status: 200, body: { ...RECORDED, lighthouseResult: lighthouse } }));
    const measured = (await new PageSpeedProvider({ fetch: api.run }).measure(PAGE, "mobile")) as SpeedMeasured;
    assert.equal(measured.lab?.performanceScore, null);
    assert.equal(measured.lab?.error, "Lighthouse was unable to reliably load the page you requested.");
  });

  it("a key Google refuses, an answer that is not JSON, a network failure and a test past its deadline are outcomes, never carrying the key", async () => {
    const refusedKey = {
      error: {
        code: 400,
        message: `API key not valid: ${KEY}. Please pass a valid API key.`,
        errors: [{ reason: "badRequest" }],
        status: "INVALID_ARGUMENT",
        details: [{ reason: "API_KEY_INVALID" }],
      },
    };
    const bad = await new PageSpeedProvider({
      fetch: pagespeedAnswering(() => ({ status: 400, body: refusedKey })).run,
      apiKey: KEY,
    }).measure(PAGE, "mobile");
    assert.equal(bad.outcome, "error");
    if (bad.outcome === "error") assert.equal(bad.reason, "key_refused");
    assert.ok(!bad.detail.includes(KEY));

    const notJson = await new PageSpeedProvider({
      fetch: pagespeedAnswering(() => ({ status: 200, body: "<html>" })).run,
    }).measure(PAGE, "mobile");
    assert.ok(notJson.outcome === "error" && notJson.reason === "bad_answer");

    const offline = (async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    }) as typeof fetch;
    const down = await new PageSpeedProvider({ fetch: offline, apiKey: KEY }).measure(PAGE, "mobile");
    assert.ok(down.outcome === "error" && down.reason === "network" && !down.detail.includes(KEY));

    const started = Date.now();
    const slow = await new PageSpeedProvider({ fetch: pagespeedAnswering(() => "hang").run, timeoutMs: 50 }).measure(
      PAGE,
      "mobile",
    );
    assert.ok(slow.outcome === "error" && slow.reason === "timeout");
    assert.ok(Date.now() - started < 2000);

    const limited = await new PageSpeedProvider({
      fetch: pagespeedAnswering(() => ({ status: 429, body: QUOTA })).run,
    }).measure(PAGE, "mobile");
    assert.deepEqual(limited, {
      outcome: "limit",
      url: PAGE,
      strategy: "mobile",
      detail: "o Google recusou o teste sem chave, por limite de uso (429)",
    });
  });
});

// ---------- The DNS reader ----------

const ZONES: Record<string, FakeZone> = {
  "escritorio-exemplo.test": {
    ns: ["NS1.Hospedagem-Exemplo.test.", "ns2.hospedagem-exemplo.test"],
    mx: [
      { exchange: "mx2.correio-exemplo.test.", priority: 20 },
      { exchange: "MX1.correio-exemplo.test.", priority: 10 },
    ],
  },
  "www.escritorio-exemplo.test": { cname: ["Sites.Hospedagem-Exemplo.test."] },
};
const FAILING = "lento.escritorio-exemplo.test";

/** node's resolver as the DNS would answer the zones: ENOTFOUND for a name it lacks, ENODATA for a record it lacks. */
function scriptedResolver(zones: Record<string, FakeZone>, failing: string[]): DnsResolverLike & { asked: string[] } {
  const asked: string[] = [];
  const answer = <T>(host: string, pick: (zone: FakeZone) => T[] | undefined): Promise<T[]> => {
    asked.push(host);
    if (failing.includes(host))
      return Promise.reject(Object.assign(new Error(`queryNs ETIMEOUT ${host}`), { code: "ETIMEOUT" }));
    const zone = zones[host];
    if (!zone) return Promise.reject(Object.assign(new Error(`queryNs ENOTFOUND ${host}`), { code: "ENOTFOUND" }));
    const found = pick(zone);
    if (!found?.length) return Promise.reject(Object.assign(new Error(`queryNs ENODATA ${host}`), { code: "ENODATA" }));
    return Promise.resolve(found);
  };
  return {
    asked,
    resolveNs: (host) => answer(host, (zone) => zone.ns),
    resolveMx: (host) => answer(host, (zone) => zone.mx),
    resolveCname: (host) => answer(host, (zone) => zone.cname),
  };
}

function dnsContract(name: string, make: (zones: Record<string, FakeZone>, failing: string[]) => DnsReader) {
  describe(`DNS reader contract: ${name}`, () => {
    it("answers the name servers, the mail exchanges by priority and the canonical names, in lower case and without the final dot", async () => {
      const dns = make(ZONES, [FAILING]);
      assert.deepEqual(await dns.ns("Escritorio-Exemplo.test."), [
        "ns1.hospedagem-exemplo.test",
        "ns2.hospedagem-exemplo.test",
      ]);
      assert.deepEqual(await dns.mx("escritorio-exemplo.test"), [
        "mx1.correio-exemplo.test",
        "mx2.correio-exemplo.test",
      ]);
      assert.deepEqual(await dns.cname("www.escritorio-exemplo.test"), ["sites.hospedagem-exemplo.test"]);
    });

    it("answers an empty list for a name that does not exist and for a record the name does not have", async () => {
      const dns = make(ZONES, [FAILING]);
      assert.deepEqual(await dns.ns("nao-existe.escritorio-exemplo.test"), []);
      assert.deepEqual(await dns.cname("escritorio-exemplo.test"), []);
      assert.deepEqual(await dns.mx("www.escritorio-exemplo.test"), []);
    });

    it("says when the DNS does not answer, without the name in the message, and refuses what is not a domain before asking", async () => {
      const dns = make(ZONES, [FAILING]);
      await assert.rejects(dns.ns(FAILING), (error: unknown) => {
        assert.ok(error instanceof DnsUnavailableError);
        assert.ok(!error.message.includes("lento"));
        return true;
      });
      for (const wrong of ["", "não é domínio", "http://escritorio-exemplo.test/", "a..b"]) {
        await assert.rejects(dns.mx(wrong), InvalidHostError, wrong);
      }
    });
  });
}

dnsContract("fake", (zones, failing) => new FakeDnsReader(zones, { failing }));
dnsContract("node", (zones, failing) => new NodeDnsReader({ resolver: scriptedResolver(zones, failing) }));

describe("the node DNS reader", () => {
  it("gives up at its deadline", async () => {
    const silent: DnsResolverLike = {
      resolveNs: () => new Promise(() => {}),
      resolveMx: () => new Promise(() => {}),
      resolveCname: () => new Promise(() => {}),
    };
    await assert.rejects(
      new NodeDnsReader({ resolver: silent, timeoutMs: 30 }).ns("escritorio-exemplo.test"),
      (error: unknown) => {
        assert.ok(error instanceof DnsUnavailableError);
        assert.equal(error.code, "ETIMEOUT");
        return true;
      },
    );
  });

  it("asks an international name in its ASCII form", async () => {
    const resolver = scriptedResolver({ "xn--advocacia-so-paulo-ctb.test": { ns: ["ns1.exemplo.test"] } }, []);
    assert.deepEqual(await new NodeDnsReader({ resolver }).ns("advocacia-são-paulo.test"), ["ns1.exemplo.test"]);
    assert.deepEqual(resolver.asked, ["xn--advocacia-so-paulo-ctb.test"]);
  });
});
