import { describe, expect, it } from "vitest";
import type { ArtRead } from "./art.ts";
import type { ContentBoardRead, ContentPieceRead } from "./content.ts";
import { artToDraw, piecePanelView } from "./content-panel.ts";

const TODAY = "2099-03-02";
const say = (key: string, values?: Record<string, string | number>) =>
  values && Object.keys(values).length > 0 ? `${key}(${JSON.stringify(values)})` : key;

const SLIDES = [
  { role: "gancho" as const, label: "DIVÓRCIO", title: "Sem briga", lines: [], cards: [], figure: null },
  { role: "ponto" as const, label: "CARTÓRIO", title: "Com acordo", lines: [], cards: [], figure: null },
];

function art(over: Partial<ArtRead> = {}): ArtRead {
  return {
    version: 1,
    state: "pronta",
    format: "carrossel",
    ratio: "4:5",
    slides: SLIDES,
    color: "#1a2b3c",
    theme_choice: null,
    theme: "claro",
    firm_name: "Escritório Exemplo",
    logo_file_id: "f0000000-0000-4000-8000-000000000000",
    files: [
      { slide: 1, file_id: "f1000000-0000-4000-8000-000000000000", width: 1080, height: 1350, bytes: 120 * 1024 },
      { slide: 2, file_id: "f2000000-0000-4000-8000-000000000000", width: 1080, height: 1350, bytes: 90 * 1024 },
    ],
    pdf_file_id: "f3000000-0000-4000-8000-000000000000",
    zip_file_id: "f4000000-0000-4000-8000-000000000000",
    over: [],
    problem: null,
    asked_at: "2099-03-01T09:00:00Z",
    drawn_at: "2099-03-01T12:20:00Z",
    ...over,
  };
}

function piece(over: Partial<ContentPieceRead> = {}): ContentPieceRead {
  return {
    id: "p",
    status: "em_validacao",
    origin: "atendimento",
    title: "Divórcio consensual",
    area_id: null,
    area_name: "Família",
    asked: 0,
    asked_from: null,
    asked_to: null,
    examples: null,
    network: "instagram",
    format: "carrossel",
    ratio: "4:5",
    planned_on: "2099-03-12",
    hook: "Sem briga",
    hook_type: null,
    caption: "Uma legenda",
    slides: SLIDES,
    written_at: "2099-03-01T08:00:00Z",
    work: null,
    work_failed: false,
    change_note: null,
    check: { version: "publicidade-v1", findings: [], swapped: [], ai: { pontos: [] } },
    art_state: "pronta",
    art_rounds: 0,
    art: art(),
    approved_art_version: null,
    approved_by_name: null,
    approved_oab: null,
    approved_at: null,
    published_link: null,
    published_at: null,
    request: null,
    format_asked: null,
    requested_by_name: null,
    requested_at: null,
    hash: "0123456789abcdef0123456789abcdef",
    updated_at: "2099-03-01T12:20:00Z",
    ...over,
  };
}

function board(over: Partial<ContentBoardRead> = {}): ContentBoardRead {
  return {
    settings: null,
    may: { settings: false, approve: true, act: true },
    area: null,
    areas: [],
    request_areas: [],
    taken: [],
    lawyers: [{ user_id: "u", name: "Ana Exemplo", oab: "GO 38301" }],
    pieces: [],
    did: { conversations: 0, areas: 0, topics: 0, written: 0, shortened: 0, drawn: 0, checked: 0, swapped: 0 },
    brand: { color: "#1a2b3c", theme: null, logo_file_id: null, firm_name: "Escritório Exemplo", may_theme: false },
    reading: null,
    ...over,
  };
}

describe("a piece a person asked for, in its panel (MK-082)", () => {
  it("says who asked and when, with their words, and the format they chose before it is written", () => {
    const view = piecePanelView(
      piece({
        origin: "pessoa",
        status: "em_fila",
        work: "write",
        written_at: null,
        format: "carrossel",
        format_asked: "story",
        request: "Um story sobre o intervalo para almoço.",
        requested_by_name: "Helena Prado Exemplo",
        // 01:30 in UTC is still the day before in Brasília.
        requested_at: "2099-03-02T01:30:00Z",
        examples: ["não sai"],
      }),
      board(),
      TODAY,
      say,
    );
    expect(view.origin).toEqual({
      line: 'cntp.origin_requested({"name":"Helena Prado Exemplo","day":"01/03/2099"})',
      examples: [],
      request: "Um story sobre o intervalo para almoço.",
    });
    expect(view.facts).toContainEqual({ name: "cntp.fact_format", value: "format.story" });
  });

  it("keeps the questions of a piece of the attendance, and no request", () => {
    const view = piecePanelView(piece({ examples: ["Como provo?"] }), board(), TODAY, say);
    expect(view.origin.request).toBeNull();
    expect(view.origin.examples).toEqual(["Como provo?"]);
  });
});

describe("a piece's art in its panel", () => {
  it("draws an art drawn, says what OneJur checked and gives each file by its one-minute address", () => {
    const view = piecePanelView(piece(), board(), TODAY, say).art!;
    expect(view.draw).toMatchObject({ logoUrl: "/api/arquivos/f0000000-0000-4000-8000-000000000000", foresee: false });
    expect(view.state.tone).toBe("done");
    expect(view.state.line).toContain("arte.drawn");
    expect(view.checks).toEqual([
      "arte.check_letters",
      "arte.check_margin_feed",
      'arte.check_files({"count":2,"size":"1080×1350","weight":"arte.weight_range({\\"least\\":90,\\"most\\":120})"})',
    ]);
    expect(view.files).toEqual({
      slides: [
        { index: 0, href: "/api/arquivos/f1000000-0000-4000-8000-000000000000" },
        { index: 1, href: "/api/arquivos/f2000000-0000-4000-8000-000000000000" },
      ],
      zip: "/api/arquivos/f4000000-0000-4000-8000-000000000000",
      pdf: "/api/arquivos/f3000000-0000-4000-8000-000000000000",
    });
    expect(view.retry).toBeNull();
  });

  it("foresees while OneJur draws, and keeps the files for when it is drawn", () => {
    const view = piecePanelView(
      piece({ status: "produzindo", art_state: "pedida", art: art({ state: "pedida", files: [], drawn_at: null }) }),
      board(),
      TODAY,
      say,
    ).art!;
    expect(view.draw?.foresee).toBe(true);
    expect(view.state).toEqual({ tone: "onejur", line: "arte.drawing" });
    expect(view.files).toBeNull();
    expect(view.theme).toBeNull();
  });

  it("says what did not fit as OneJur's while it shortens, and the person's once its rounds are spent", () => {
    const over = art({ state: "nao_coube", over: [{ index: 2, reason: "titulo_linhas" }], files: [] });
    const lawyer = piecePanelView(piece({ art_state: "nao_coube", art: over }), board(), TODAY, say).art!;
    expect(lawyer.state).toEqual({ tone: "person", line: "arte.over_lawyer" });
    expect(lawyer.over).toEqual([{ index: 2, reason: "titulo_linhas" }]);
    const shortening = piecePanelView(
      piece({ status: "produzindo", art_state: "nao_coube", work: "shorten", art: over }),
      board(),
      TODAY,
      say,
    ).art!;
    expect(shortening).toMatchObject({ draw: null, state: { tone: "onejur", line: "arte.over_onejur" } });
  });

  it("says a failure, and offers it again to who acts with the lawyer", () => {
    const failed = art({ state: "falhou", problem: "timeout", files: [], drawn_at: null });
    const view = piecePanelView(piece({ art_state: "falhou", art: failed }), board(), TODAY, say).art!;
    expect(view.state).toEqual({ tone: "failed", line: "arte.failed_timeout" });
    expect(view.retry).toBe("arte.retry");
    const visit = piecePanelView(
      piece({ art_state: "falhou", art: failed }),
      board({ may: { settings: false, approve: false, act: false } }),
      TODAY,
      say,
    ).art!;
    expect(visit.retry).toBeNull();
  });

  it("says a piece with no art, and the day OneJur draws one still in the queue", () => {
    expect(piecePanelView(piece({ art_state: "sem_arte", art: null }), board(), TODAY, say).art).toMatchObject({
      draw: null,
      state: { tone: "info", line: "arte.none" },
    });
    expect(
      piecePanelView(piece({ status: "em_fila", art_state: null, art: null }), board(), TODAY, say).art?.state.line,
    ).toBe('arte.coming({"day":"day.on_weekend({\\"weekday\\":\\"sábado\\",\\"day\\":\\"7/3\\"})"})');
    expect(piecePanelView(piece({ status: "ideia", art: null, written_at: null }), board(), TODAY, say).art).toBeNull();
  });

  it("never draws an art whose texts OneJur is writing again", () => {
    expect(artToDraw(piece({ status: "em_fila", work: "rewrite" }))).toBeNull();
    expect(piecePanelView(piece({ status: "em_fila", work: "rewrite" }), board(), TODAY, say).art).toMatchObject({
      draw: null,
      state: { line: "arte.redraw" },
    });
  });

  it("offers the theme only to who manages the firm, while the lawyer reads it", () => {
    const manager = board({ brand: { ...board().brand, may_theme: true, theme: "escuro" } });
    const view = piecePanelView(piece(), manager, TODAY, say).art!;
    expect(view.theme?.chosen).toBe("escuro");
    expect(view.theme?.options.map((option) => option.key)).toEqual([null, "claro", "escuro", "marca"]);
    expect(
      piecePanelView(piece({ status: "aguardando", approved_at: "2099-03-01T13:00:00Z" }), manager, TODAY, say).art
        ?.theme,
    ).toBeNull();
    expect(piecePanelView(piece(), board(), TODAY, say).art?.theme).toBeNull();
  });
});

describe("the approval and the acts, with the art", () => {
  it("says the approval keeps the art's version, and shows which one was approved", () => {
    expect(piecePanelView(piece(), board(), TODAY, say).approval?.confirm).toBe("cntp.approve_line_art");
    expect(
      piecePanelView(piece({ art_state: "falhou", art: art({ state: "falhou", files: [] }) }), board(), TODAY, say)
        .approval?.confirm,
    ).toBe("cntp.approve_line");
    const approved = piecePanelView(
      piece({ status: "aguardando", approved_at: "2099-03-01T13:00:00Z", approved_art_version: 2 }),
      board(),
      TODAY,
      say,
    );
    expect(approved.approved?.art).toBe('cntp.approved_art_value({"n":2})');
    expect(approved.publish?.imageLine).toBe("cntp.step_image_art");
  });

  it("asks the art now from the queue, never once it is asked", () => {
    const queued = piecePanelView(piece({ status: "em_fila", art_state: null, art: null }), board(), TODAY, say);
    expect(queued.acts.artNow).toContain("cntp.art_now_line");
    expect(piecePanelView(piece(), board(), TODAY, say).acts.artNow).toBeNull();
  });
});
