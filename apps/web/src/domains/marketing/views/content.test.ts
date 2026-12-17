import { describe, expect, it } from "vitest";
import {
  approversOf,
  cardDay,
  contentAddressOf,
  contentBoardOf,
  contentDidLines,
  contentHref,
  contentWaits,
  contentWeekLines,
  contentWeekOf,
  didWords,
  pieceStanding,
  sentenceDay,
  standingWords,
  type ContentPieceRead,
} from "./content.ts";

const AREA = "6f1c2a52-8c4e-4d7a-9b1e-2a6f0c3d5e71";
const PIECE = "0b7d5e2a-1c3f-4a6b-9d8e-7f6a5b4c3d2e";
const TODAY = "2099-03-02";

const say = (key: string, values?: Record<string, string | number>) =>
  values && Object.keys(values).length > 0 ? `${key}(${JSON.stringify(values)})` : key;

function piece(over: Partial<ContentPieceRead> = {}): ContentPieceRead {
  return {
    id: PIECE,
    status: "em_fila",
    origin: "atendimento",
    title: "Horas extras sem registro de ponto",
    area_id: AREA,
    area_name: "Trabalhista",
    asked: 4,
    asked_from: "2099-01-30",
    asked_to: "2099-02-28",
    examples: ["Como provo a hora extra?"],
    network: "instagram",
    format: "carrossel",
    ratio: "4:5",
    planned_on: "2099-03-12",
    hook: "Sem ponto, sem prova?",
    hook_type: "mito",
    caption: "Legenda",
    slides: [],
    written_at: "2099-03-01T09:00:00Z",
    work: null,
    work_failed: false,
    change_note: null,
    check: { version: "publicidade-v1", findings: [], swapped: [], ai: { pontos: [] } },
    art_state: null,
    art_rounds: 0,
    art: null,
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
    hash: "abc",
    updated_at: "2099-03-01T09:00:00Z",
    ...over,
  };
}

describe("the address of the Conteúdo", () => {
  it("reads the area, a piece and the settings, leaving out what is malformed", () => {
    expect(contentAddressOf({ area: AREA, peca: PIECE, ajustes: "1", pedir: "1" })).toEqual({
      area: AREA,
      piece: PIECE,
      settings: true,
      request: true,
    });
    expect(contentAddressOf({ area: "x", peca: ["y"], ajustes: "sim", pedir: "2" })).toEqual({
      area: null,
      piece: null,
      settings: false,
      request: false,
    });
  });

  it("keeps the area and opens one panel at a time", () => {
    const here = { area: AREA, piece: null, settings: false, request: false };
    expect(contentHref(here)).toBe(`/marketing/conteudo?area=${AREA}`);
    expect(contentHref(here, { piece: PIECE })).toBe(`/marketing/conteudo?area=${AREA}&peca=${PIECE}`);
    expect(contentHref({ ...here, settings: true }, { piece: PIECE })).toBe(
      `/marketing/conteudo?area=${AREA}&peca=${PIECE}`,
    );
    expect(contentHref({ area: null, piece: null, settings: false, request: false }, { settings: true })).toBe(
      "/marketing/conteudo?ajustes=1",
    );
    expect(contentHref({ area: null, piece: PIECE, settings: false, request: false }, { piece: null })).toBe(
      "/marketing/conteudo",
    );
    expect(contentHref(here, { request: true })).toBe(`/marketing/conteudo?area=${AREA}&pedir=1`);
    expect(contentHref({ ...here, request: true }, { piece: PIECE })).toBe(
      `/marketing/conteudo?area=${AREA}&peca=${PIECE}`,
    );
  });
});

describe("where a piece stands", () => {
  it("is OneJur's while it owes the texts, and says when it fails", () => {
    expect(pieceStanding(piece({ status: "ideia" }), TODAY)).toMatchObject({ key: "standing.idea", turn: "onejur" });
    expect(pieceStanding(piece({ work: "write", written_at: null }), TODAY).key).toBe("standing.writing");
    expect(pieceStanding(piece({ work: "write", written_at: null, work_failed: true }), TODAY).key).toBe(
      "standing.failed",
    );
    expect(pieceStanding(piece({ work: "rewrite" }), TODAY).key).toBe("standing.rewriting");
    expect(pieceStanding(piece({ work: "shorten" }), TODAY).key).toBe("standing.shortening");
  });

  it("goes to its art five days before its day, and OneJur draws it", () => {
    expect(pieceStanding(piece(), TODAY)).toEqual({
      key: "standing.to_art_on",
      values: { day: "2099-03-07" },
      turn: "onejur",
    });
    expect(pieceStanding(piece({ planned_on: "2099-03-06" }), TODAY).key).toBe("standing.to_art_today");
    expect(pieceStanding(piece({ status: "produzindo", art_state: "pedida" }), TODAY)).toMatchObject({
      key: "standing.drawing",
      turn: "onejur",
    });
    expect(pieceStanding(piece({ status: "produzindo", work: "shorten" }), TODAY).key).toBe("standing.shortening");
  });

  it("says, with the lawyer, an art that did not fit after OneJur's rounds, or that OneJur could not draw", () => {
    expect(pieceStanding(piece({ status: "em_validacao", art_state: "nao_coube" }), TODAY)).toMatchObject({
      key: "standing.lawyer_over",
      turn: "person",
    });
    expect(pieceStanding(piece({ status: "em_validacao", art_state: "falhou" }), TODAY).key).toBe(
      "standing.lawyer_no_art",
    );
    expect(pieceStanding(piece({ status: "em_validacao", art_state: "pronta" }), TODAY).key).toBe("standing.lawyer");
    expect(pieceStanding(piece({ status: "em_validacao", art_state: "sem_arte" }), TODAY).key).toBe("standing.lawyer");
  });

  it("is a person's while the lawyer reads it, saying what the rule still finds", () => {
    expect(pieceStanding(piece({ status: "em_validacao" }), TODAY)).toMatchObject({
      key: "standing.lawyer",
      turn: "person",
    });
    const found = piece({
      status: "em_validacao",
      check: {
        version: "publicidade-v1",
        findings: [{ code: "specialty", article: "art. 3º, III", excerpt: "especialistas", where: "legenda" }],
        swapped: [],
        ai: null,
      },
    });
    expect(pieceStanding(found, TODAY)).toMatchObject({ key: "standing.findings", values: { found: 1 } });
    expect(standingWords(pieceStanding(found, TODAY), TODAY, say)).toBe('standing.findings({"found":"n.excerpt_one"})');
  });

  it("says who approved it and when it goes out, then that it was published", () => {
    expect(
      pieceStanding(piece({ status: "aguardando", approved_by_name: "Ana", planned_on: "2099-03-02" }), TODAY),
    ).toMatchObject({ key: "standing.publish_today", values: { name: "Ana" } });
    expect(pieceStanding(piece({ status: "aguardando", approved_by_name: "Ana" }), TODAY).key).toBe(
      "standing.publish_on",
    );
    // Who approved left the firm: still approved, said without a name.
    expect(pieceStanding(piece({ status: "aguardando" }), TODAY).key).toBe("standing.approved_on");
    const published = pieceStanding(piece({ status: "publicado", published_at: "2099-03-01T15:00:00Z" }), TODAY);
    expect(published).toMatchObject({ key: "standing.published", turn: "done" });
    expect(standingWords(published, TODAY, say)).toBe('standing.published({"day":"01/03/2099"})');
  });
});

describe("what waits for a person", () => {
  it("lists the approvals and the publications, the first to go out first", () => {
    const waits = contentWaits([
      piece({ id: "b", status: "em_validacao", planned_on: "2099-03-09" }),
      piece({ id: "a", status: "em_validacao", planned_on: "2099-03-05" }),
      piece({ id: "c", status: "aguardando", planned_on: "2099-03-04" }),
      piece({ id: "d", status: "em_fila" }),
    ]);
    expect(waits.approve.map((one) => one.id)).toEqual(["a", "b"]);
    expect(waits.publish.map((one) => one.id)).toEqual(["c"]);
  });
});

describe("what OneJur did this week", () => {
  const none = { conversations: 0, areas: 0, topics: 0, written: 0, shortened: 0, drawn: 0, checked: 0, swapped: 0 };

  it("says nothing of a count of zero", () => {
    expect(contentDidLines(none)).toEqual([]);
  });

  it("says a reading that found nothing, and one with no conversation, as done", () => {
    expect(contentDidLines({ ...none, areas: 2, conversations: 5 }).map((line) => line.key)).toEqual([
      "did.read_nothing",
    ]);
    expect(contentDidLines({ ...none, areas: 1 }).map((line) => line.key)).toEqual(["did.read_empty"]);
  });

  it("lists the reading, the pautas, the shortening, the arts and the check with its swaps", () => {
    const lines = contentDidLines({
      conversations: 12,
      areas: 2,
      topics: 3,
      written: 2,
      shortened: 1,
      drawn: 3,
      checked: 3,
      swapped: 2,
    });
    expect(lines.map((line) => line.key)).toEqual([
      "did.read",
      "did.written",
      "did.shortened",
      "did.drawn",
      "did.checked_swapped",
    ]);
    expect(didWords(lines[3]!, say)).toBe('did.drawn({"arts":"n.art({\\"count\\":3})"})');
    expect(didWords(lines[0]!, say)).toBe(
      'did.read({"conversations":"n.conversation({\\"count\\":12})","areas":"n.area({\\"count\\":2})","topics":"n.topic({\\"count\\":3})"})',
    );
    expect(didWords(lines[1]!, say)).toBe('did.written({"pautas":"n.pauta({\\"count\\":2})"})');
    expect(didWords({ key: "did.read_empty", values: { areas: 1 } }, say)).toBe(
      'did.read_empty({"areas":"n.area_one"})',
    );
  });
});

describe("the days", () => {
  it("says today, tomorrow and the weekday with its article", () => {
    expect(sentenceDay("2099-03-02", TODAY, say)).toBe("day.today");
    expect(sentenceDay("2099-03-03", TODAY, say)).toBe("day.tomorrow");
    // 2099-03-05 is a Thursday; 2099-03-07 a Saturday.
    expect(sentenceDay("2099-03-05", TODAY, say)).toBe('day.on({"weekday":"quinta","day":"5/3"})');
    expect(sentenceDay("2099-03-07", TODAY, say)).toBe('day.on_weekend({"weekday":"sábado","day":"7/3"})');
  });

  it("draws a card's day short", () => {
    expect(cardDay(null, TODAY, say)).toBe("day.none");
    expect(cardDay("2099-03-02", TODAY, say)).toBe('day.today_short({"day":"2/3"})');
    expect(cardDay("2099-03-05", TODAY, say)).toBe("qui 5/3");
  });
});

describe("who approves", () => {
  const lawyers = [
    { user_id: "u1", name: "Ana Exemplo", oab: "GO 12345" },
    { user_id: "u2", name: "Bruno Exemplo", oab: "SP 54321" },
  ];
  const settings = {
    since: "2099-03-01",
    off_at: null,
    instagram: "@exemplo",
    linkedin: null,
    youtube: null,
    per_week: 3,
    approvers: "any_lawyer" as const,
    approver_ids: null,
    area_ids: null,
  };

  it("is any lawyer at the OAB, the ones listed, or nobody yet", () => {
    expect(approversOf({ settings, lawyers })).toEqual({ kind: "any", names: ["Ana Exemplo", "Bruno Exemplo"] });
    expect(approversOf({ settings: { ...settings, approvers: "listed", approver_ids: ["u2"] }, lawyers })).toEqual({
      kind: "listed",
      names: ["Bruno Exemplo"],
    });
    expect(approversOf({ settings, lawyers: [] })).toEqual({ kind: "none", names: [] });
  });
});

describe("the board read back", () => {
  it("reads each piece's art and the brand, an old answer with none", () => {
    const board = contentBoardOf({
      settings: null,
      may: { settings: true, approve: false, act: true },
      area: null,
      areas: [],
      lawyers: [],
      pieces: [
        {
          ...piece(),
          art_rounds: undefined,
          art: { state: "pedida", format: "post", ratio: "4:5", slides: [], firm_name: "Exemplo", theme: "x" },
        },
      ],
      did: { conversations: 0, areas: 0, topics: 0, written: 0, shortened: 0, checked: 0, swapped: 0 },
      reading: null,
    });
    expect(board?.pieces[0]?.art).toMatchObject({ state: "pedida", theme: null, files: [], over: [] });
    expect(board?.pieces[0]?.art_rounds).toBe(0);
    expect(board?.did.drawn).toBe(0);
    expect(board?.brand).toEqual({ color: null, theme: null, logo_file_id: null, firm_name: null, may_theme: false });
  });

  it("refuses what is not a board and keeps the slides a list", () => {
    expect(contentBoardOf(null)).toBeNull();
    expect(contentBoardOf({ pieces: [] })).toBeNull();
    const board = contentBoardOf({
      settings: null,
      may: { settings: true, approve: false, act: true },
      area: null,
      areas: [],
      lawyers: [],
      pieces: [{ ...piece(), slides: "x", examples: null }],
      did: { conversations: 0, areas: 0, topics: 0, written: 0, shortened: 0, checked: 0, swapped: 0 },
      reading: null,
    });
    expect(board?.pieces[0]?.slides).toBeNull();
  });
});

describe("the Hoje's week", () => {
  it("orders the week by day, marks the next to go out and counts only the week's own", () => {
    const week = {
      on: true,
      from: "2099-03-02",
      to: "2099-03-08",
      pieces: [
        piece({ id: "c", status: "em_fila", planned_on: "2099-03-05" }),
        piece({ id: "a", status: "em_validacao", planned_on: "2099-02-27" }),
        piece({ id: "b", status: "publicado", planned_on: "2099-03-06", published_at: "2099-03-02T13:00:00Z" }),
        piece({ id: "d", status: "aguardando", planned_on: "2099-03-03" }),
      ],
    };
    const { lines, inWeek } = contentWeekLines(week, TODAY);
    expect(lines.map((line) => [line.piece.id, line.day, line.next])).toEqual([
      ["a", "2099-02-27", false],
      ["b", "2099-03-02", false],
      ["d", "2099-03-03", true],
      ["c", "2099-03-05", false],
    ]);
    expect(inWeek).toBe(3);
  });

  it("reads a week that is off, and nothing that is not a week", () => {
    expect(contentWeekOf(null)).toBeNull();
    expect(contentWeekOf({ on: false })).toEqual({ on: false, from: null, to: null, pieces: [] });
  });
});
