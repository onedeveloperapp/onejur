import { describe, expect, it } from "vitest";
import { DEFAULT_COLOUR, keptPages, readSiteFacts, siteOrigin, writtenHeads } from "./site-facts.ts";
import { mapPages } from "@onejur/site/map";

const applyUrl = (token: string) => `https://app.onejur.test/vaga/${token}`;

/** The database's answer for an invented firm, as private.site_facts writes it. */
const answer = {
  firm: {
    name: "Prado Advocacia",
    city: "Goiânia",
    state: "GO",
    address: "Rua 10, 200, Setor Oeste, Goiânia, GO",
    postal_code: "74000-000",
    phone: "(62) 3333-4444",
    email: "contato@prado.test",
    registration: "OAB/GO 1.234",
    cnpj: null,
  },
  brand: {
    color: "#1A5F4A",
    logo: {
      file_id: "f0000000-0000-4000-8000-000000000001",
      path: "org/x/logo/1",
      mime: "image/png",
      width: 400,
      height: 120,
    },
  },
  whatsapp: { number: "5562999990000", attendant: "Clara" },
  areas: [
    { id: "a1", name: "Direito do Consumidor" },
    { id: "a2", name: "Direito do consumidor" },
  ],
  team: [
    {
      id: "u1",
      name: "Ana Prado",
      title: "Sócia",
      registrations: ["OAB/GO 99.991"],
      areas: ["Direito do Consumidor"],
      photo: { file_id: "f0000000-0000-4000-8000-000000000002", path: "org/x/avatar/2", mime: "image/jpeg" },
    },
    { id: "u2", name: "Rui Lima", title: "Advogado", registrations: [], areas: [], photo: null },
    { id: "u3", name: "Sem título", title: null, registrations: [], areas: [], photo: null },
    {
      id: "u4",
      name: "Lia Gomes",
      title: "Advogada",
      registrations: [],
      areas: [],
      photo: { file_id: "f0000000-0000-4000-8000-000000000003", path: "org/x/avatar/3", mime: "image/heic" },
    },
  ],
  vacancies: [
    { id: "v1", title: "Advogado júnior", about: "Atendimento e audiências.", posted: "2099-01-10", token: "tok1" },
    { id: "v2", title: "Sem link", about: null, posted: "2099-01-10", token: null },
  ],
  articles: [
    {
      id: "x1",
      slug: "quanto-tempo-demora",
      title: "Quanto tempo demora uma ação contra o banco",
      description: "Depende do caso e do juizado.",
      area_id: "a1",
      author: { name: "Ana Prado", registration: "OAB/GO 99.991" },
      published: "2099-02-01",
      updated: "2099-02-03",
      answer: "Depende do caso.",
      sections: [
        { question: "E o recurso", answer: "Leva mais tempo." },
        { question: "", answer: "x" },
      ],
      sources: [
        { name: "Lei 9.099/1995", date: "1995-09-26" },
        { name: "Sem data", date: "" },
      ],
    },
  ],
  site: {
    subdomain: "prado-advocacia",
    platform_host: "sites.onejur.test",
    custom_host: null,
    published_version: 2,
    note: "Atendemos aos sábados.",
  },
};

describe("readSiteFacts", () => {
  const read = readSiteFacts(answer, applyUrl);

  it("shapes the firm, its brand, its WhatsApp and what it asked the site to say", () => {
    expect(read?.facts.firm).toMatchObject({
      name: "Prado Advocacia",
      city: "Goiânia",
      phone: "6233334444",
      hours: null,
    });
    expect(read?.facts.brand).toEqual({
      logoPath: "/marca/logo.png",
      logoSize: { width: 400, height: 120 },
      colour: "#1a5f4a",
    });
    expect(read?.facts.whatsapp).toEqual({ number: "5562999990000", attendant: "Clara" });
    expect(read?.note).toBe("Atendemos aos sábados.");
  });

  it("gives every area an address of its own, two alike told apart", () => {
    expect(read?.facts.areas.map((area) => area.slug)).toEqual(["direito-do-consumidor", "direito-do-consumidor-2"]);
  });

  it("shows only the members with a name and a title, and a photo only of a kind a page draws", () => {
    expect(read?.facts.team.map((member) => [member.id, member.photoPath])).toEqual([
      ["u1", "/equipe/u1.jpg"],
      ["u2", null],
      ["u4", null],
    ]);
    expect(read?.images).toEqual([
      {
        fileId: "f0000000-0000-4000-8000-000000000001",
        storagePath: "org/x/logo/1",
        path: "/marca/logo.png",
        contentType: "image/png",
      },
      {
        fileId: "f0000000-0000-4000-8000-000000000002",
        storagePath: "org/x/avatar/2",
        path: "/equipe/u1.jpg",
        contentType: "image/jpeg",
      },
    ]);
  });

  it("lists a vacancy only with its own page in OneJur", () => {
    expect(read?.facts.vacancies).toEqual([
      {
        id: "v1",
        slug: "advogado-junior",
        title: "Advogado júnior",
        city: "Goiânia",
        mode: null,
        description: "Atendimento e audiências.",
        posted: "2099-01-10",
        validThrough: null,
        applyUrl: "https://app.onejur.test/vaga/tok1",
      },
    ]);
    expect(readSiteFacts(answer, () => null)?.facts.vacancies).toEqual([]);
  });

  it("keeps an article's complete sections and its named sources", () => {
    const article = read?.facts.articles[0];
    expect(article?.sections).toEqual([{ question: "E o recurso", answer: "Leva mais tempo." }]);
    expect(article?.sources).toEqual([
      { name: "Lei 9.099/1995", date: "1995-09-26", url: null },
      { name: "Sem data", date: "", url: null },
    ]);
  });

  it("falls back to the package's colour, and reads nothing without a firm", () => {
    expect(readSiteFacts({ ...answer, brand: null }, applyUrl)?.facts.brand).toEqual({
      logoPath: null,
      logoSize: null,
      colour: DEFAULT_COLOUR,
    });
    expect(readSiteFacts(null, applyUrl)).toBeNull();
    expect(readSiteFacts({ firm: { name: " " } }, applyUrl)).toBeNull();
  });
});

describe("siteOrigin", () => {
  const place = { subdomain: "prado", platformHost: "sites.onejur.test", customHost: null, publishedVersion: 1 };

  it("answers on the platform's domain, then on the firm's own once it is live", () => {
    expect(siteOrigin(place)).toBe("https://prado.sites.onejur.test");
    expect(siteOrigin({ ...place, customHost: "www.prado.test" })).toBe("https://www.prado.test");
  });

  it("has no address while the operator has not given the sites' domain", () => {
    expect(siteOrigin({ ...place, platformHost: null })).toBeNull();
    expect(siteOrigin(null)).toBeNull();
  });
});

describe("the map the database keeps", () => {
  const read = readSiteFacts(answer, applyUrl)!;

  it("keeps the pages OneJur writes and the privacy page, never a vacancy's or an article's own", () => {
    const kept = keptPages(mapPages(read.facts));
    expect(kept.map((page) => page.key)).toEqual([
      "inicio",
      "area-a1",
      "area-a2",
      "equipe",
      "contato",
      "vagas",
      "artigos",
      "privacidade",
    ]);
    expect(kept.every((page) => page.title.length <= 60 && page.description.length <= 155)).toBe(true);
  });

  it("keeps a head a person wrote where it still fits", () => {
    const heads = writtenHeads([
      { key: "contato", title: "Fale com o escritório em Goiânia", description: "Endereço." },
    ]);
    const contact = mapPages(read.facts, heads).find((page) => page.key === "contato");
    expect(contact?.title).toBe("Fale com o escritório em Goiânia");
    expect(contact?.description).toBe("Endereço.");
  });
});
