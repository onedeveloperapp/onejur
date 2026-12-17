// A piece's panel as the page says it (parity MK-045 to MK-047, MK-050 to MK-054): what it is and where it stands,
// its art (drawn in the browser with the code of the files, where the drawing stands, what did not fit, what OneJur
// checked, the files to download and the firm's theme), where it came from, the pauta OneJur wrote, the OAB's check
// line by line with what OneJur swapped and the AI's reading beside it, who approves or who approved, the steps to
// publish by hand, and the acts the person may take on it now. Pure: every word comes from the catalog through `say`,
// so the island that draws the panel carries no rule.
import { artDayOf, type ContentNetwork, type ContentSlide } from "@onejur/rules/conteudo";
import { PUBLICITY_LINES } from "@onejur/rules/publicity";
import { type ArtRead, themeChoices } from "./art.ts";
import type { ArtThemeKey } from "./art-theme.ts";
import {
  approversOf,
  brasiliaDay,
  findingsOf,
  fullDay,
  pieceStanding,
  sentenceDay,
  standingWords,
  type ContentBoardRead,
  type ContentPieceRead,
  type ContentTurn,
} from "./content.ts";

type Say = (key: string, values?: Record<string, string | number>) => string;

export interface PanelSlide {
  key: string;
  head: string;
  label: string;
  title: string;
  lines: string[];
  cards: { title: string; text: string }[];
  figure: { value: string; caption: string; source: string | null } | null;
}

/** The piece's panel, every word already said. */
export interface PiecePanelView {
  id: string;
  heading: string;
  title: string;
  standing: string;
  turn: ContentTurn;
  facts: { name: string; value: string }[];
  /** Where the piece came from: the questions summed up, or the words a person of the firm asked it in (MK-082). */
  origin: { line: string; examples: string[]; request: string | null };
  changeAsked: string | null;
  pauta: { hook: string; caption: string; slides: PanelSlide[] } | null;
  notWritten: string | null;
  check: {
    rule: string;
    lines: { key: string; text: string; article: string; found: string[] }[];
    swaps: string[];
    ai: { state: "none" | "points" | "failed"; line: string; points: { trecho: string; motivo: string }[] };
  } | null;
  /** In validation: whether this person approves now, what is said when not, and what the approval keeps. */
  approval: { can: boolean; hash: string; line: string | null; registerHref: string | null; confirm: string } | null;
  approved: { by: string; when: string; art: string | null } | null;
  publish: {
    title: string;
    imageLine: string;
    caption: string;
    postLine: string | null;
    linkHint: string;
    /** The network the post's link must be of, checked as the person types (the database checks it again). */
    network: ContentNetwork;
    /** What the field says when it is sent empty. */
    linkMissing: string;
  } | null;
  published: { href: string; when: string } | null;
  art: PanelArt | null;
  acts: { drop: string | null; artNow: string | null; change: boolean };
}

/** The tone of the art's state line: drawn, OneJur at it, the person's to settle, failed, or said for information. */
export type ArtTone = "done" | "onejur" | "person" | "failed" | "info";

/** A piece's art in its panel (MK-050 to MK-054), every word already said. */
export interface PanelArt {
  /** The art the browser draws with the code of the files, where the firm's logo opens, and whether it foresees. */
  draw: { art: ArtRead; logoUrl: string | null; foresee: boolean } | null;
  state: { tone: ArtTone; line: string };
  /** What did not fit, slide by slide (from 1), as OneJur's server found it. */
  over: { index: number; reason: string }[];
  /** What OneJur checked of an art drawn. */
  checks: string[];
  /** Each slide's JPEG (from 0), the carousel's ZIP and PDF, opened by an address of one minute. */
  files: { slides: { index: number; href: string }[]; zip: string | null; pdf: string | null } | null;
  /** The firm's theme, for who manages the firm's account, while the piece is with the lawyer. */
  theme: { chosen: ArtThemeKey | null; options: { key: ArtThemeKey | null; label: string }[]; scope: string } | null;
  /** "Pedir a arte de novo", when OneJur could not draw it. */
  retry: string | null;
}

/** Where a file of the firm opens, by an address signed for one minute (MK-054). */
export const fileHref = (fileId: string): string => `/api/arquivos/${fileId}`;

const kilobytes = (bytes: number): number => Math.max(1, Math.round(bytes / 1024));

/**
 * The art a screen draws of a piece (the panel's preview, the board card's first slide): the latest version asked,
 * while its texts are the piece's (none while OneJur writes them again) and the piece is one the Artes draw.
 */
export function artToDraw(
  piece: Pick<ContentPieceRead, "art" | "art_state" | "work" | "status">,
): { art: ArtRead; logoUrl: string | null } | null {
  const art = piece.art;
  if (!art || piece.work !== null || piece.art_state === "sem_arte" || piece.status === "ideia") return null;
  return { art, logoUrl: art.logo_file_id ? fileHref(art.logo_file_id) : null };
}

const NO_ART: Pick<PanelArt, "over" | "checks" | "files" | "theme" | "retry"> = {
  over: [],
  checks: [],
  files: null,
  theme: null,
  retry: null,
};

/**
 * The art of a piece in its panel: drawn while the texts it was asked with are the piece's (never while OneJur
 * rewrites them, nor a piece the Artes do not draw); where it stands, in whose turn; what OneJur checked and the files,
 * once drawn; the theme, for who manages the firm, while a lawyer still reads it; and the way to ask it again.
 */
function artPanel(piece: ContentPieceRead, board: ContentBoardRead, today: string, say: Say): PanelArt | null {
  const written = Boolean(piece.written_at) && piece.slides !== null && piece.slides.length > 0;
  if (!written || piece.status === "ideia") return null;
  if (piece.art_state === "sem_arte") return { ...NO_ART, draw: null, state: { tone: "info", line: say("arte.none") } };
  const art = piece.art;
  if (piece.work === "shorten")
    return { ...NO_ART, draw: null, state: { tone: "onejur", line: say("arte.over_onejur") } };
  if (piece.work !== null) {
    return art ? { ...NO_ART, draw: null, state: { tone: "onejur", line: say("arte.redraw") } } : null;
  }
  if (!art) {
    if (piece.status !== "em_fila" || !piece.planned_on) return null;
    const day = artDayOf(piece.planned_on);
    const when = day <= today ? say("day.today") : sentenceDay(day, today, say);
    return { ...NO_ART, draw: null, state: { tone: "onejur", line: say("arte.coming", { day: when }) } };
  }
  const withLawyer = piece.status === "em_validacao";
  const state: PanelArt["state"] =
    art.state === "pedida"
      ? { tone: "onejur", line: say("arte.drawing") }
      : art.state === "pronta"
        ? {
            tone: "done",
            line: say("arte.drawn", {
              when: art.drawn_at ? moment(art.drawn_at) : "",
              theme: say(`arte.theme_${art.theme ?? "claro"}`),
            }),
          }
        : art.state === "nao_coube"
          ? withLawyer
            ? { tone: "person", line: say("arte.over_lawyer") }
            : { tone: "onejur", line: say("arte.over_onejur") }
          : { tone: "failed", line: say(art.problem === "timeout" ? "arte.failed_timeout" : "arte.failed") };

  let checks: string[] = [];
  let files: PanelArt["files"] = null;
  const first = art.files[0];
  if (art.state === "pronta" && first) {
    const sizes = art.files.map((file) => kilobytes(file.bytes));
    const least = Math.min(...sizes);
    const most = Math.max(...sizes);
    const weight = least === most ? say("arte.weight_one", { kb: least }) : say("arte.weight_range", { least, most });
    const size = `${first.width}×${first.height}`;
    checks = [
      say("arte.check_letters"),
      say(art.format === "story" ? "arte.check_margin_story" : "arte.check_margin_feed"),
      art.files.length === 1
        ? say("arte.check_files_one", { size, weight })
        : say("arte.check_files", { count: art.files.length, size, weight }),
    ];
    files = {
      slides: art.files.map((file) => ({ index: file.slide - 1, href: fileHref(file.file_id) })),
      zip: art.zip_file_id ? fileHref(art.zip_file_id) : null,
      pdf: art.pdf_file_id ? fileHref(art.pdf_file_id) : null,
    };
  }

  const choices = themeChoices(board.brand);
  const theme =
    board.brand.may_theme && board.may.act && withLawyer && art.state !== "pedida"
      ? {
          chosen: choices.chosen,
          options: [
            { key: null, label: say("arte.theme_auto") },
            ...choices.offered.map((key) => ({ key, label: say(`arte.theme_${key}`) })),
          ],
          scope: say("arte.theme_scope"),
        }
      : null;

  const drawn = artToDraw(piece);
  return {
    draw: drawn ? { ...drawn, foresee: art.state === "pedida" } : null,
    state,
    over: art.state === "nao_coube" ? art.over.map((item) => ({ index: item.index, reason: item.reason })) : [],
    checks,
    files,
    theme,
    retry: art.state === "falhou" && withLawyer && board.may.act ? say("arte.retry") : null,
  };
}

const ROLE_KEYS = new Set(["gancho", "ponto", "chamada"]);

function slidesOf(slides: readonly ContentSlide[] | null, say: Say): PanelSlide[] {
  return (slides ?? []).map((slide, index) => ({
    key: `${index}`,
    head: [say("cntp.slide", { n: index + 1 }), ROLE_KEYS.has(slide.role) ? say(`cntp.role_${slide.role}`) : ""]
      .filter(Boolean)
      .join(" · "),
    label: slide.label ?? "",
    title: slide.title ?? "",
    lines: slide.lines ?? [],
    cards: slide.cards ?? [],
    figure: slide.figure
      ? {
          value: slide.figure.value,
          caption: slide.figure.caption ?? "",
          source: slide.figure.source ? say("cntp.source", { source: slide.figure.source }) : null,
        }
      : null,
  }));
}

/** A moment as a person reads it in Brasília: "05/03/2099 às 14:20". */
function moment(iso: string): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((one) => one.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} às ${part("hour")}:${part("minute")}`;
}

export function piecePanelView(
  piece: ContentPieceRead,
  board: ContentBoardRead,
  today: string,
  say: Say,
): PiecePanelView {
  const standing = pieceStanding(piece, today);
  const written = Boolean(piece.written_at) && piece.slides !== null && piece.slides.length > 0;
  const facts: { name: string; value: string }[] = [];
  if (piece.area_name) facts.push({ name: say("cntp.fact_area"), value: piece.area_name });
  if (piece.planned_on) facts.push({ name: say("cntp.fact_day"), value: fullDay(piece.planned_on) });
  if (piece.network) facts.push({ name: say("cntp.fact_network"), value: say(`network.${piece.network}`) });
  // The format a person chose is the piece's from the start; the one OneJur chooses, once written.
  const format = piece.format_asked ?? (written ? piece.format : null);
  if (format) facts.push({ name: say("cntp.fact_format"), value: say(`format.${format}`) });
  // The AI names the hook's kind in lower case ("mito"); a fact's value starts as the others do.
  if (piece.hook_type && written) {
    const kind = piece.hook_type.trim();
    facts.push({ name: say("cntp.fact_hook_type"), value: kind.charAt(0).toLocaleUpperCase("pt-BR") + kind.slice(1) });
  }

  const examples = piece.origin === "atendimento" ? (piece.examples ?? []) : [];
  const origin =
    piece.origin === "pessoa"
      ? piece.request && piece.requested_by_name && piece.requested_at
        ? say("cntp.origin_requested", {
            name: piece.requested_by_name,
            day: fullDay(brasiliaDay(new Date(piece.requested_at))),
          })
        : say("cntp.origin_person")
      : piece.asked > 0 && piece.asked_from && piece.asked_to
        ? piece.asked === 1
          ? say("cntp.origin_asked_one", { from: fullDay(piece.asked_from), to: fullDay(piece.asked_to) })
          : say("cntp.origin_asked", {
              count: piece.asked,
              from: fullDay(piece.asked_from),
              to: fullDay(piece.asked_to),
            })
        : say("cntp.origin_script");

  const check = piece.check && written ? piece.check : null;
  const found = findingsOf(piece);
  const ai = check?.ai ?? null;

  const open = piece.status !== "publicado";
  const pending = piece.work !== null;
  const approvers = approversOf(board);
  const approval =
    piece.status === "em_validacao" && written
      ? {
          can: board.may.approve && found === 0 && check !== null,
          hash: piece.hash,
          line:
            found > 0
              ? say("cntp.approve_findings")
              : board.may.approve
                ? null
                : approvers.kind === "none"
                  ? say("cntp.approve_none")
                  : approvers.kind === "listed"
                    ? say("cntp.approve_who", { names: approvers.names.join(", ") })
                    : say("cntp.approve_any"),
          registerHref: approvers.kind === "none" ? "/settings/atuacao" : null,
          // The approval keeps the art's version beside the texts (MK-045): said so when there is an art drawn.
          confirm: say(piece.art?.state === "pronta" ? "cntp.approve_line_art" : "cntp.approve_line"),
        }
      : null;

  const approved =
    (piece.status === "aguardando" || piece.status === "publicado") && piece.approved_at
      ? {
          by: piece.approved_by_name
            ? piece.approved_oab
              ? say("cntp.approved_value", { name: piece.approved_by_name, oab: piece.approved_oab })
              : piece.approved_by_name
            : "",
          when: moment(piece.approved_at),
          art: piece.approved_art_version ? say("cntp.approved_art_value", { n: piece.approved_art_version }) : null,
        }
      : null;
  const drawn = piece.art?.state === "pronta" && piece.work === null;

  const address = piece.network ? board.settings?.[piece.network] : null;
  const publish =
    piece.status === "aguardando" && board.may.act && piece.network
      ? {
          title: say("cntp.publish_title", { where: say(`where.${piece.network}`) }),
          imageLine: say(drawn ? "cntp.step_image_art" : "cntp.step_image_line"),
          caption: piece.caption ?? "",
          postLine: address ? say("cntp.step_post", { address }) : null,
          linkHint: say("cntp.link_hint", { network: say(`network.${piece.network}`) }),
          network: piece.network,
          linkMissing: say("cntp.link_missing", { network: say(`network.${piece.network}`) }),
        }
      : null;

  return {
    id: piece.id,
    heading: say(`cntp.title_${piece.status}`),
    title: piece.title,
    standing: standingWords(standing, today, say),
    turn: standing.turn,
    facts,
    origin: { line: origin, examples, request: piece.origin === "pessoa" ? piece.request : null },
    changeAsked: piece.change_note && pending ? say("cntp.change_asked", { note: piece.change_note }) : null,
    pauta: written
      ? { hook: piece.hook ?? "", caption: piece.caption ?? "", slides: slidesOf(piece.slides, say) }
      : null,
    notWritten: !written && piece.status !== "ideia" ? say("cntp.not_written") : null,
    check: check
      ? {
          rule: say("cntp.check_rule", { version: check.version }),
          lines: PUBLICITY_LINES.map((line) => ({
            key: line.key,
            text: say(`check.${line.key}`),
            article: line.article,
            found: check.findings
              .filter((finding) => (line.codes as readonly string[]).includes(finding.code))
              .map((finding) => say("cntp.check_found", { excerpt: finding.excerpt, where: finding.where })),
          })),
          swaps: check.swapped.map((swap) =>
            swap.para
              ? say("cntp.check_swapped", { from: swap.de, to: swap.para })
              : say("cntp.check_cut", { from: swap.de }),
          ),
          ai:
            ai === null
              ? { state: "failed", line: say("cntp.ai_failed"), points: [] }
              : ai.pontos.length === 0
                ? { state: "none", line: say("cntp.ai_none"), points: [] }
                : { state: "points", line: say("cntp.ai_points"), points: ai.pontos },
        }
      : null,
    approval,
    approved,
    publish,
    published:
      piece.status === "publicado" && piece.published_link
        ? { href: piece.published_link, when: piece.published_at ? moment(piece.published_at) : "" }
        : null,
    art: artPanel(piece, board, today, say),
    acts: {
      drop: board.may.act && open ? say(piece.status === "ideia" ? "cntp.drop_idea" : "cntp.drop") : null,
      artNow:
        board.may.act && piece.status === "em_fila" && written && !pending && piece.planned_on
          ? say("cntp.art_now_line", { day: sentenceDay(artDayOf(piece.planned_on), today, say) })
          : null,
      change: board.may.act && open && written && !pending && piece.status !== "ideia",
    },
  };
}
