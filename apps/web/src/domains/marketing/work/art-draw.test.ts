import { FakeObjectStore } from "@onejur/storage/fake";
import type { Sql } from "postgres";
import { describe, expect, it } from "vitest";
import { artTheme } from "../views/art-theme.ts";
import { type ArtTarget, barredSlides, drawArt, slideHash } from "./art-draw.ts";
import { type ArtRenderer, fakeArtRenderer, httpArtRenderer } from "./art-render.ts";

const SLIDES = [
  { role: "gancho" as const, label: "DIVÓRCIO", title: "Sem briga", lines: [], cards: [], figure: null },
  { role: "chamada" as const, label: "SALVE", title: "Guarde", lines: [], cards: [], figure: null },
];

function target(over: Partial<ArtTarget> = {}): ArtTarget {
  return {
    org_id: "00000000-0000-4000-8000-00000000000a",
    piece_id: "00000000-0000-4000-8000-00000000000b",
    version: 1,
    format: "carrossel",
    ratio: "4:5",
    title: "Divórcio consensual",
    slides: SLIDES,
    color: "#1a2b3c",
    theme_choice: null,
    firm_name: "Escritório Exemplo",
    logo: null,
    previous: [],
    ...over,
  };
}

let places = 0;

/** The database as the drawing reaches it: worker.art_file_reserve, answering a place, or none once it is stale. */
function reserving(stale = false) {
  const reserved: { name: unknown; mime: unknown }[] = [];
  const paths: string[] = [];
  const sql = (async (_strings: TemplateStringsArray, ...values: unknown[]) => {
    if (stale) return [];
    reserved.push({ name: values[1], mime: values[2] });
    places += 1;
    const n = String(places).padStart(12, "0");
    paths.push(`org/x/content_art/${n}`);
    return [{ file_id: `00000000-0000-4000-8000-${n}`, path: `org/x/content_art/${n}` }];
  }) as unknown as Sql;
  return { sql, reserved, paths };
}

const signal = new AbortController().signal;
const renderer = fakeArtRenderer();

describe("an art drawn on OneJur's server", () => {
  it("keeps each slide's JPEG, the carousel's PDF and ZIP, named from the title, measured", async () => {
    const { sql, reserved } = reserving();
    const store = new FakeObjectStore();
    const drawn = await drawArt({ sql, signal }, "art", target(), { renderer, store }, false);
    expect(drawn?.result).toMatchObject({ outcome: "pronta", theme: "claro" });
    expect(reserved).toEqual([
      { name: "divorcio-consensual-01.jpg", mime: "image/jpeg" },
      { name: "divorcio-consensual-02.jpg", mime: "image/jpeg" },
      { name: "divorcio-consensual.pdf", mime: "application/pdf" },
      { name: "divorcio-consensual.zip", mime: "application/zip" },
    ]);
    expect(store.objects.size).toBe(4);
    expect(drawn?.measures.map((one) => one.measure.detectedMime)).toEqual([
      "image/jpeg",
      "image/jpeg",
      "application/pdf",
      "application/zip",
    ]);
    expect(drawn?.made).toHaveLength(4);
  });

  it("keeps the file of a slide that did not change, drawing only the PDF and the ZIP again", async () => {
    const first = reserving();
    const store = new FakeObjectStore();
    const drawn = await drawArt({ sql: first.sql, signal }, "art", target(), { renderer, store }, false);
    if (drawn?.result.outcome !== "pronta") throw new Error("not drawn");
    const previous = drawn.result.files.map((file, i) => ({
      ...file,
      path: first.paths[i]!,
    }));
    const again = reserving();
    const redrawn = await drawArt(
      { sql: again.sql, signal },
      "art2",
      target({ version: 2, previous }),
      { renderer, store },
      false,
    );
    expect(again.reserved.map((one) => one.name)).toEqual(["divorcio-consensual.pdf", "divorcio-consensual.zip"]);
    expect(redrawn?.result).toMatchObject({ outcome: "pronta", files: drawn.result.files });
  });

  it("draws again a slide whose brand changed", () => {
    const theme = artTheme("#1a2b3c", null);
    expect(slideHash(target(), 0, theme)).not.toBe(slideHash(target({ firm_name: "Outro Escritório" }), 0, theme));
    expect(slideHash(target(), 0, theme)).not.toBe(slideHash(target(), 0, artTheme("#1a2b3c", "escuro")));
  });

  it("never draws a text the OAB's rule bars, and says which slide", async () => {
    const barred = [{ ...SLIDES[0]!, title: "O melhor escritório" }, SLIDES[1]!];
    expect(barredSlides(barred)).toEqual([{ index: 1, reason: "texto_barrado", code: "persuasive" }]);
    const silent: ArtRenderer = {
      name: "silent",
      render: () => {
        throw new Error("never called");
      },
    };
    const drawn = await drawArt(
      { ...reserving(), signal },
      "art",
      target({ slides: barred }),
      { renderer: silent, store: new FakeObjectStore() },
      false,
    );
    expect(drawn?.result).toMatchObject({ outcome: "nao_coube", over: [{ index: 1, reason: "texto_barrado" }] });
  });

  it("says what did not fit, slide by slide, and keeps nothing", async () => {
    const long = {
      ...SLIDES[0]!,
      title: "Um título longo demais que nunca caberia em três linhas da arte do escritório",
    };
    const { sql, reserved } = reserving();
    const drawn = await drawArt(
      { sql, signal },
      "art",
      target({ slides: [long, SLIDES[1]!] }),
      { renderer, store: new FakeObjectStore() },
      false,
    );
    expect(drawn?.result.outcome).toBe("nao_coube");
    const over = drawn?.result.outcome === "nao_coube" ? drawn.result.over : [];
    expect(over.map((item) => item.index)).toEqual(over.map(() => 1));
    expect(over.map((item) => item.reason)).toContain("titulo_linhas");
    expect(reserved).toEqual([]);
  });

  it("waits for a renderer while it has tries, and fails on the last", async () => {
    const store = new FakeObjectStore();
    await expect(
      drawArt({ ...reserving(), signal }, "art", target(), { renderer: null, store }, false),
    ).rejects.toThrow("art_renderer_missing");
    const drawn = await drawArt({ ...reserving(), signal }, "art", target(), { renderer: null, store }, true);
    expect(drawn?.result).toEqual({ outcome: "falhou", problem: "renderer" });
  });

  it("tries again a store that failed, and says it on the last try", async () => {
    const store = new FakeObjectStore();
    store.script("unavailable");
    await expect(drawArt({ ...reserving(), signal }, "art", target(), { renderer, store }, false)).rejects.toThrow(
      "storage_trouble",
    );
    store.script("unavailable");
    const drawn = await drawArt({ ...reserving(), signal }, "art", target(), { renderer, store }, true);
    expect(drawn?.result).toEqual({ outcome: "falhou", problem: "store" });
  });

  it("gives up a version that is no longer to be drawn", async () => {
    const drawn = await drawArt(
      { ...reserving(true), signal },
      "art",
      target(),
      { renderer, store: new FakeObjectStore() },
      false,
    );
    expect(drawn).toBeNull();
  });
});

describe("the service that draws", () => {
  const job = {
    format: "post" as const,
    ratio: "4:5" as const,
    slides: [{ role: "gancho" as const, label: null, title: "Sem briga" }],
    theme: artTheme(null, null),
    firmName: "Escritório Exemplo",
    logo: null,
    draw: [0],
  };

  it("posts the job to /arte and keeps its answer only in its shape", async () => {
    const asked: string[] = [];
    const answer = [{ index: 0, problems: [], jpeg: "AAAA", width: 1080, height: 1350 }];
    const http = httpArtRenderer({
      url: "http://render:8791/",
      fetch: async (url) => {
        asked.push(String(url));
        return new Response(JSON.stringify(answer), { status: 200 });
      },
    });
    expect(await http.render(job)).toEqual(answer);
    expect(asked).toEqual(["http://render:8791/arte"]);
  });

  it("is unavailable when it cannot be reached, refuses, or answers out of shape", async () => {
    const answering = (response: () => Promise<Response>) =>
      httpArtRenderer({ url: "http://render:8791", fetch: response }).render(job);
    await expect(answering(() => Promise.reject(new Error("down")))).rejects.toThrow("art_render_unreachable");
    await expect(answering(async () => new Response("busy", { status: 503 }))).rejects.toThrow("art_render_status_503");
    await expect(answering(async () => new Response("[]", { status: 200 }))).rejects.toThrow("art_render_answer");
  });
});
