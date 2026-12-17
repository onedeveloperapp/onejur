import { describe, expect, it } from "vitest";
import { unzipFiles } from "@onejur/documents/zip";
import { FakeDnsReader, FakePageFetcher } from "@onejur/presence/fake";
import { buildSite } from "@onejur/site/files";
import type { PageContent, SiteFacts } from "@onejur/site/types";
import type { ReadFacts } from "../views/site-facts.ts";
import { applyUrlOf, builtOnOf, readDomain, siteInput, siteZip, withImages } from "./site-work.ts";

const facts: SiteFacts = {
  firm: {
    name: "Prado Advocacia",
    city: "Goiânia",
    state: "GO",
    address: null,
    postalCode: null,
    phone: null,
    email: null,
    registration: null,
    cnpj: null,
    hours: null,
  },
  brand: { logoPath: "/marca/logo.png", logoSize: { width: 400, height: 120 }, colour: "#1f5f4a" },
  whatsapp: { number: "5562900000000", attendant: "Lia" },
  areas: [
    { id: "a1", name: "Direito do Consumidor", slug: "direito-do-consumidor" },
    { id: "a2", name: "Direito Trabalhista", slug: "direito-trabalhista" },
  ],
  team: [
    {
      id: "m1",
      name: "Ana Prado",
      title: "Sócia",
      registrations: ["OAB/GO 99.991"],
      areas: [],
      photoPath: "/equipe/m1.jpg",
    },
  ],
  vacancies: [],
  articles: [],
};

const words = (heading: string): PageContent => ({
  heading,
  lead: "Como o escritório atende.",
  blocks: [{ key: "b1", kind: "text", heading: null, paragraphs: ["O atendimento começa pelo WhatsApp."] }],
  summary: null,
});

const stored = [
  {
    key: "inicio",
    role: "inicio" as const,
    ref: null,
    path: "/",
    title: "Prado Advocacia em Goiânia",
    description: "O escritório.",
    content: words("Prado Advocacia"),
  },
  {
    key: "area-a1",
    role: "area" as const,
    ref: "a1",
    path: "/areas/direito-do-consumidor",
    title: "Consumidor",
    description: "Consumo.",
    content: words("Direito do Consumidor"),
  },
  // An area added after the publication was asked: its words are still being written.
  {
    key: "area-a2",
    role: "area" as const,
    ref: "a2",
    path: "/areas/direito-trabalhista",
    title: "Trabalhista",
    description: "Trabalho.",
    content: null,
  },
  {
    key: "equipe",
    role: "equipe" as const,
    ref: null,
    path: "/equipe",
    title: "Equipe",
    description: "Quem atende.",
    content: words("Equipe"),
  },
  {
    key: "contato",
    role: "contato" as const,
    ref: null,
    path: "/contato",
    title: "Contato",
    description: "Onde fica.",
    content: words("Contato"),
  },
  {
    key: "privacidade",
    role: "privacidade" as const,
    ref: null,
    path: "/privacidade",
    title: "Privacidade",
    description: "Os dados.",
    content: null,
  },
];

describe("a version of the firm's site", () => {
  it("leaves out a page whose words are still being written, and the menu with it; the privacy page is the code's", () => {
    const input = siteInput(facts, stored);
    expect(input.pages.map((page) => page.key)).toEqual(["inicio", "area-a1", "equipe", "contato", "privacidade"]);
    expect(input.pages.find((page) => page.key === "contato")?.title).toBe("Contato");
    const files = buildSite(input, { origin: "https://prado.sites.onejur.test", builtOn: "2099-03-01", images: [] });
    expect(files.some((file) => file.path === "areas/direito-trabalhista/index.html")).toBe(false);
    expect(files.find((file) => file.path === "index.html")?.body).not.toContain("direito-trabalhista");
    expect(files.some((file) => file.path === "privacidade/index.html")).toBe(true);
  });

  it("points only to the images that were read", () => {
    const read: ReadFacts = { facts, images: [], place: null, note: null };
    const kept = withImages(read, [
      { path: "equipe/m1.jpg", contentType: "image/jpeg", body: "AAAA", encoding: "base64" },
    ]);
    expect(kept.brand).toEqual({ logoPath: null, logoSize: null, colour: "#1f5f4a" });
    expect(kept.team[0]?.photoPath).toBe("/equipe/m1.jpg");
  });

  it("goes into one compressed ZIP, with the manifest of its files", () => {
    const { zip, manifest } = siteZip([
      {
        path: "index.html",
        contentType: "text/html; charset=utf-8",
        body: "<h1>Prado</h1>".repeat(50),
        encoding: "utf8",
      },
      {
        path: "marca/logo.png",
        contentType: "image/png",
        body: Buffer.from([137, 80, 78, 71]).toString("base64"),
        encoding: "base64",
      },
    ]);
    expect(manifest).toEqual([
      { path: "index.html", type: "text/html; charset=utf-8", bytes: 700 },
      { path: "marca/logo.png", type: "image/png", bytes: 4 },
    ]);
    const back = unzipFiles(zip);
    expect(back.map((file) => file.name)).toEqual(["index.html", "marca/logo.png"]);
    expect([...back[1]!.bytes]).toEqual([137, 80, 78, 71]);
  });

  it("is dated by Brasília's day, and links a vacancy only where OneJur knows its own address", () => {
    expect(builtOnOf(new Date("2099-03-02T01:30:00Z"))).toBe("2099-03-01");
    expect(applyUrlOf("https://app.onejur.test")("tok 1")).toBe("https://app.onejur.test/vaga/tok%201");
    expect(applyUrlOf(null)("tok")).toBeNull();
  });
});

describe("a reading of the firm's own domain", () => {
  const target = { host: "www.prado.test", target: "prado.sites.onejur.test" };

  it("says who serves the DNS, the e-mail entries, and that it is live once the site answers by it", async () => {
    const dns = new FakeDnsReader({
      "www.prado.test": { cname: ["prado.sites.onejur.test."] },
      "prado.test": {
        ns: ["a.dns.br"],
        mx: [
          { exchange: "mx2.prado.test", priority: 20 },
          { exchange: "mx1.prado.test", priority: 10 },
        ],
      },
    });
    const fetcher = new FakePageFetcher({ "https://www.prado.test/": { status: 200, body: "<h1>Prado</h1>" } });
    expect(await readDomain(target, dns, fetcher)).toEqual({
      provider: "Registro.br",
      mx: ["mx1.prado.test", "mx2.prado.test"],
      seen: null,
      problem: null,
      pointing: true,
      live: true,
    });
  });

  it("points and is not live while the site does not answer by it yet", async () => {
    const dns = new FakeDnsReader({ "www.prado.test": { cname: ["prado.sites.onejur.test"] } });
    const fetcher = new FakePageFetcher({ "https://www.prado.test/": { error: "tls" } });
    expect(await readDomain(target, dns, fetcher)).toMatchObject({ pointing: true, live: false, provider: null });
  });

  it("says where the name points when it is not the site", async () => {
    const dns = new FakeDnsReader({ "www.prado.test": { cname: ["prado.wixdns.test"] } });
    expect(await readDomain(target, dns, new FakePageFetcher())).toMatchObject({
      pointing: false,
      problem: "elsewhere",
      seen: "prado.wixdns.test",
    });
  });

  it("fails when the resolvers do not answer, for the job to try again", async () => {
    const dns = new FakeDnsReader({}, { failing: ["www.prado.test"] });
    await expect(readDomain(target, dns, new FakePageFetcher())).rejects.toThrow();
  });
});
