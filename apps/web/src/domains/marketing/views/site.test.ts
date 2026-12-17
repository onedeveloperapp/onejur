import { describe, expect, it } from "vitest";
import {
  articleStanding,
  changesWaiting,
  type DiagnosisResult,
  diagnosisMeasures,
  findingLines,
  insidePreview,
  latestDiagnosis,
  measureText,
  pageStanding,
  previewHref,
  proposedSite,
  publishBlocker,
  publishing,
  siteAddress,
  siteAddressOf,
  siteBoardOf,
  siteEarly,
  siteHref,
  siteLabel,
  siteLive,
  siteMemberOf,
  siteStage,
  siteWaits,
  sourceDate,
  type SiteArticleRead,
  type SiteBoardRead,
  type SitePageRead,
} from "./site.ts";

const ME = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";

const content = { heading: "Direito do consumidor", lead: "Uma abertura.", blocks: [], summary: null };

function page(over: Partial<SitePageRead> = {}): SitePageRead {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    key: "inicio",
    role: "inicio",
    ref: null,
    path: "/",
    title: "Prado Advocacia",
    description: "Escritório em Campinas.",
    head_by: "onejur",
    hidden: false,
    content,
    state: "written",
    findings: [],
    written_at: "2026-12-16T12:00:00Z",
    rewrite_block: null,
    rewrite_request: null,
    rewrite_at: null,
    area_name: null,
    ...over,
  };
}

function article(over: Partial<SiteArticleRead> = {}): SiteArticleRead {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    state: "waiting",
    area_id: null,
    area_name: "Consumidor",
    question: "Quanto tempo leva?",
    asked: 3,
    author_id: ME,
    author_name: "Ana Prado",
    slug: "quanto-tempo-leva",
    title: "Quanto tempo leva",
    description: "Uma descrição.",
    answer: "Depende.",
    sections: [],
    sources: [],
    findings: [],
    return_note: null,
    written_at: null,
    approved_at: null,
    published_version: null,
    hash: "0123456789abcdef0123456789abcdef",
    ...over,
  };
}

function board(
  over: Partial<SiteBoardRead> = {},
  site: Partial<NonNullable<SiteBoardRead["site"]>> = {},
): SiteBoardRead {
  return {
    site: {
      stage: "assembled",
      subdomain: "prado",
      note: null,
      current_url: null,
      current_from: null,
      build_asked_at: "2026-12-16T10:00:00Z",
      publish_asked_version: 0,
      published_version: 0,
      published_at: null,
      synced_version: 0,
      synced_at: null,
      changed_at: null,
      taken_down_at: null,
      ...site,
    },
    may: { publish: true, sign: true },
    me: ME,
    platform_host: "sites.exemplo.test",
    proposal: { profile: null, email_domains: [] },
    pages: [page(), page({ id: "p2", key: "privacidade", role: "privacidade", path: "/privacidade", content: null })],
    members: [],
    articles: [],
    topics: [],
    domain: null,
    diagnoses: [],
    facts: null,
    reach: { contacts: 0, vacancies: 0 },
    ...over,
  };
}

describe("the board", () => {
  it("reads an answer of the database and refuses what is not one", () => {
    expect(siteBoardOf(null)).toBeNull();
    expect(siteBoardOf({ may: {} })).toBeNull();
    expect(siteBoardOf(board())?.me).toBe(ME);
  });

  it("starts at first before the site was asked", () => {
    expect(siteStage(board({ site: null }))).toBe("first");
    expect(siteStage(board({}, { stage: "writing" }))).toBe("writing");
  });

  it("keeps a site that was on the air out of the first steps while OneJur writes a page", () => {
    expect(siteEarly(board({ site: null }))).toBe(true);
    expect(siteEarly(board({}, { stage: "writing", published_version: 0 }))).toBe(true);
    expect(
      siteEarly(board({}, { stage: "writing", published_version: 2, taken_down_at: "2099-01-04T12:00:00Z" })),
    ).toBe(false);
    expect(siteEarly(board({}, { stage: "assembled" }))).toBe(false);
  });
});

describe("the address the site answers at", () => {
  it("is the firm's domain once live, else its label on the platform's", () => {
    expect(siteAddress(board())).toBe("https://prado.sites.exemplo.test");
    expect(siteLabel(board())).toBe("prado.sites.exemplo.test");
    const live = board({
      domain: {
        id: "d",
        host: "www.prado.test",
        state: "live",
        dns_provider: null,
        mx_before: null,
        mx_now: null,
        seen: null,
        problem: null,
        checked_at: null,
        next_check_at: null,
        pointing_at: null,
        live_at: null,
        created_at: "2026-12-16T10:00:00Z",
      },
    });
    expect(siteAddress(live)).toBe("https://www.prado.test");
  });

  it("is none while the platform has no domain for the sites", () => {
    expect(siteAddress(board({ platform_host: null }))).toBeNull();
    expect(siteLabel(board({ platform_host: null }))).toBeNull();
  });

  it("answers only once the version published is on the server", () => {
    expect(siteLive(board({}, { published_version: 1, published_at: "x", synced_version: 0 }))).toBe(false);
    expect(siteLive(board({}, { published_version: 1, published_at: "x", synced_version: 1 }))).toBe(true);
    expect(
      siteLive(board({}, { published_version: 1, published_at: "x", synced_version: 1, taken_down_at: "y" })),
    ).toBe(false);
  });
});

describe("what holds a publication", () => {
  it("says the database's reasons in its order", () => {
    expect(publishBlocker(board({ platform_host: null }))).toBe("no_platform_domain");
    expect(publishBlocker(board({ pages: [page({ content: null, state: "waiting" })] }))).toBe("not_ready");
    expect(publishBlocker(board({ pages: [] }))).toBe("not_ready");
    const found = { code: "promise" as const, article: "art. 6º", excerpt: "garantimos", where: "lead" };
    expect(publishBlocker(board({ pages: [page({ findings: [found] })] }))).toBe("findings");
    expect(publishBlocker(board())).toBeNull();
  });

  it("leaves out a hidden area's page, as the database does", () => {
    const hidden = page({ id: "a", key: "consumidor", role: "area", path: "/consumidor", hidden: true, content: null });
    expect(publishBlocker(board({ pages: [page(), hidden] }))).toBeNull();
  });

  it("says when changes wait and when a version is on its way", () => {
    expect(changesWaiting(board({}, { published_version: 1, published_at: "x", changed_at: "y" }))).toBe(true);
    expect(changesWaiting(board({}, { changed_at: "y" }))).toBe(false);
    expect(publishing(board({}, { publish_asked_version: 1 }))).toBe(true);
    expect(publishing(board({}, { publish_asked_version: 1, published_version: 1, published_at: "x" }))).toBe(true);
    expect(
      publishing(board({}, { publish_asked_version: 1, published_version: 1, published_at: "x", synced_version: 1 })),
    ).toBe(false);
  });
});

describe("where a page and an article stand", () => {
  it("says a page's turn", () => {
    expect(pageStanding(page({ hidden: true }))).toBe("hidden");
    expect(pageStanding(page({ role: "privacidade", content: null }))).toBe("code");
    expect(pageStanding(page({ rewrite_request: "mude" }))).toBe("rewriting");
    expect(pageStanding(page({ state: "failed", content: null }))).toBe("failed");
    expect(pageStanding(page({ content: null, state: "waiting" }))).toBe("writing");
    expect(
      pageStanding(page({ findings: [{ code: "price", article: "art. 3º, I", excerpt: "grátis", where: "b1" }] })),
    ).toBe("findings");
    expect(pageStanding(page())).toBe("written");
  });

  it("says an article's turn for this person", () => {
    expect(articleStanding(article(), ME)).toBe("yours");
    expect(articleStanding(article({ author_id: OTHER }), ME)).toBe("waiting");
    expect(articleStanding(article({ state: "approved", approved_at: "x" }), ME)).toBe("next");
    expect(articleStanding(article({ state: "approved", approved_at: "x", published_version: 2 }), ME)).toBe("live");
    expect(articleStanding(article({ state: "writing" }), ME)).toBe("writing");
  });

  it("groups the OAB's findings by the line a lawyer reads", () => {
    const lines = findingLines([
      { code: "promise", article: "art. 6º", excerpt: "garantimos", where: "lead" },
      { code: "price", article: "art. 3º, I", excerpt: "consulta grátis", where: "b2" },
      { code: "persuasive", article: "art. 3º, IV", excerpt: "o melhor", where: "title" },
    ]);
    expect(lines.map((line) => line.key)).toEqual(["valores", "persuasao", "promessa"]);
    expect(lines[0]?.found).toEqual([{ excerpt: "consulta grátis", where: "b2" }]);
  });
});

describe("what waits for this person", () => {
  it("asks their yes, their articles, the publication and the domain's entry", () => {
    const waits = siteWaits(
      board({
        members: [
          {
            user_id: ME,
            name: "Ana",
            function: "socio",
            oab: null,
            answer: "none",
            title: null,
            show_photo: false,
            asked_at: null,
          },
        ],
        articles: [article(), article({ id: "x", author_id: OTHER })],
      }),
    );
    expect(waits.member).toBe(true);
    expect(waits.articles).toHaveLength(1);
    expect(waits.publish).toBe(true);
    expect(waits.domainEntry).toBe(false);
  });

  it("asks no publication while OneJur still writes, nor of who does not publish", () => {
    expect(siteWaits(board({ pages: [page({ content: null, state: "waiting" })] })).publish).toBe(false);
    expect(siteWaits(board({ may: { publish: false, sign: false } })).publish).toBe(false);
    expect(siteWaits(board({}, { stage: "published", published_version: 1, published_at: "x" })).publish).toBe(false);
    expect(
      siteWaits(board({}, { stage: "published", published_version: 1, published_at: "x", changed_at: "y" })).publish,
    ).toBe(true);
  });
});

describe("the site the firm already has", () => {
  it("is the firm's record first, with a scheme", () => {
    expect(proposedSite(board({ proposal: { profile: "www.prado.adv.br", email_domains: [] } }))).toEqual({
      url: "https://www.prado.adv.br",
      from: "profile",
    });
  });

  it("is the team's own e-mail domain, never a mail provider's nor a reserved one", () => {
    expect(proposedSite(board({ proposal: { profile: null, email_domains: ["gmail.com", "prado.adv.br"] } }))).toEqual({
      url: "https://www.prado.adv.br",
      from: "email",
    });
    expect(proposedSite(board({ proposal: { profile: null, email_domains: ["gmail.com", "prado.test"] } }))).toBeNull();
  });
});

describe("the readings", () => {
  it("shows the one waiting first, else the latest of the site", () => {
    const one = (id: string, of: "current" | "onejur", state: "waiting" | "done" | "failed") => ({
      id,
      url: "https://www.prado.adv.br",
      of,
      state,
      result: null,
      problem: null,
      checked_at: null,
      created_at: "2026-12-16T10:00:00Z",
    });
    const read = board({
      diagnoses: [one("a", "current", "done"), one("b", "current", "waiting"), one("c", "onejur", "done")],
    });
    expect(latestDiagnosis(read, "current")?.id).toBe("b");
    expect(latestDiagnosis(read, "onejur")?.id).toBe("c");
    expect(latestDiagnosis(board(), "current")).toBeNull();
  });
});

describe("the screen's address and the preview", () => {
  it("opens a page, an article or the domain's form, and refuses what is not one", () => {
    expect(
      siteAddressOf({ pagina: "consumidor", artigo: "20000000-0000-4000-8000-000000000001", dominio: "1" }),
    ).toEqual({
      page: "consumidor",
      article: "20000000-0000-4000-8000-000000000001",
      domain: true,
    });
    expect(siteAddressOf({ pagina: "../x", artigo: "nope" })).toEqual({ page: null, article: null, domain: false });
    expect(siteHref({ page: "inicio" })).toBe("/marketing/site?pagina=inicio");
    expect(siteHref()).toBe("/marketing/site");
  });

  it("keeps the site's own links inside the preview, never another site's", () => {
    expect(previewHref("/")).toBe("/marketing/site/previa");
    expect(previewHref("/consumidor")).toBe("/marketing/site/previa/consumidor");
    const html =
      '<a href="/consumidor">x</a><img src="/marca/logo.png"><a href="//outro.test/">y</a><a href="https://z.test/">z</a>';
    expect(insidePreview(html, "/p")).toBe(
      '<a href="/p/consumidor">x</a><img src="/p/marca/logo.png"><a href="//outro.test/">y</a><a href="https://z.test/">z</a>',
    );
  });
});

describe("a lawyer's own card", () => {
  it("reads the database's answer and refuses what is not one", () => {
    expect(siteMemberOf(null)).toBeNull();
    expect(siteMemberOf({ answer: "none", areas: [] })?.answer).toBe("none");
  });
});

describe("what a reading says beyond its findings", () => {
  const base: DiagnosisResult = {
    url: "https://www.prado-exemplo.test",
    origin: "https://www.prado-exemplo.test",
    checkedAt: "2099-01-04T12:00:00Z",
    verdict: "not_ready",
    counts: { bloqueia: 0, corrigir: 1, melhorar: 0, escolha: 0 },
    findings: [],
    speed: [],
    accessibility: [],
    crawlers: [],
    pagesRead: 3,
  };

  it("takes the phone's real visits when Google has them, all three measures with their verdicts", () => {
    const read = diagnosisMeasures({
      ...base,
      speed: [
        { strategy: "desktop", basis: "page", field: { lcp: { value: 900, verdict: "good" } } },
        {
          strategy: "mobile",
          outcome: "measured",
          basis: "origin",
          field: {
            lcp: { value: 2600, verdict: "needs_improvement" },
            inp: { value: 180.4, verdict: "good" },
            cls: { value: 0.31, verdict: "poor" },
          },
          lab: { lcp: { value: 4000, verdict: "poor" } },
        },
      ],
    });
    expect(read.basis).toBe("origin");
    expect(read.metrics).toEqual([
      { key: "lcp", value: 2600, verdict: "needs_improvement" },
      { key: "inp", value: 180.4, verdict: "good" },
      { key: "cls", value: 0.31, verdict: "poor" },
    ]);
    expect(read.metrics.map(measureText)).toEqual(["2,6 s", "180 ms", "0,31"]);
  });

  it("falls back to the lab test, which has no touch, and draws nothing Google did not measure", () => {
    const lab = diagnosisMeasures({
      ...base,
      speed: [
        { strategy: "mobile", basis: "lab", field: null, lab: { lcp: { value: 3100, verdict: null }, cls: null } },
      ],
    });
    expect(lab.metrics).toEqual([{ key: "lcp", value: 3100, verdict: null }]);
    expect(lab.basis).toBe("lab");
    const none = diagnosisMeasures({ ...base, speed: [{ strategy: "mobile", outcome: "error", basis: null }] });
    expect(none).toMatchObject({ metrics: [], basis: null, speedLimited: false, accessibility: null });
    expect(diagnosisMeasures({ ...base, speed: [{ strategy: "mobile", outcome: "limit" }] }).speedLimited).toBe(true);
  });

  it("says the accessibility only when Google read it, the failed audits with their counts", () => {
    const read = diagnosisMeasures({
      ...base,
      accessibility: [
        { strategy: "mobile", score: 81, failed: [{ title: "Imagens sem texto alternativo", items: 4 }, { items: 2 }] },
      ],
    });
    expect(read.accessibility).toEqual([{ title: "Imagens sem texto alternativo", items: 4 }]);
    expect(diagnosisMeasures({ ...base, accessibility: [{ strategy: "mobile", failed: [] }] }).accessibility).toEqual(
      [],
    );
  });

  it("reads an AI robot kept out as the firm's choice, and keeps what did not run with its reason", () => {
    const read = diagnosisMeasures({
      ...base,
      crawlers: [
        { purpose: "google", choice: "blocked" },
        { purpose: "training", choice: "blocked" },
      ],
      notChecked: [{ what: "O endereço com http", why: "não abriu" }, { what: "Sem motivo" }],
    });
    expect(read.blocksAi).toBe(true);
    expect(read.notChecked).toEqual([{ what: "O endereço com http", why: "não abriu" }]);
    expect(diagnosisMeasures({ ...base, crawlers: [{ purpose: "google", choice: "blocked" }] }).blocksAi).toBe(false);
  });
});

describe("a source's date", () => {
  it("reads as people read it, and keeps what is not a date", () => {
    expect(sourceDate("2014-12-22")).toBe("22/12/2014");
    expect(sourceDate("2014-12")).toBe("12/2014");
    expect(sourceDate("2014")).toBe("2014");
    expect(sourceDate(" dezembro de 2014 ")).toBe("dezembro de 2014");
  });
});
