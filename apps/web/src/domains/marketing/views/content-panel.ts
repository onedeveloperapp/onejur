// A piece's panel as the page says it (parity MK-045 to MK-047): what it is and where it stands, where it came from,
// the pauta OneJur wrote, the OAB's check line by line with what OneJur swapped and the AI's reading beside it, who
// approves or who approved, the steps to publish by hand, and the acts the person may take on it now. Pure: every
// word comes from the catalog through `say`, so the island that draws the panel carries no rule.
import { artDayOf, type ContentSlide } from "@onejur/rules/conteudo";
import { PUBLICITY_LINES } from "@onejur/rules/publicity";
import {
  approversOf,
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
  origin: { line: string; examples: string[] };
  changeAsked: string | null;
  pauta: { hook: string; caption: string; slides: PanelSlide[] } | null;
  notWritten: string | null;
  check: {
    rule: string;
    lines: { key: string; text: string; article: string; found: string[] }[];
    swaps: string[];
    ai: { state: "none" | "points" | "failed"; line: string; points: { trecho: string; motivo: string }[] };
  } | null;
  /** In validation: whether this person approves now, and what is said when not. */
  approval: { can: boolean; hash: string; line: string | null; registerHref: string | null } | null;
  approved: { by: string; when: string } | null;
  publish: { title: string; imageLine: string; caption: string; postLine: string | null; linkHint: string } | null;
  published: { href: string; when: string } | null;
  acts: { drop: string | null; validateNow: string | null; change: boolean };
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
  if (piece.format && written) facts.push({ name: say("cntp.fact_format"), value: say(`format.${piece.format}`) });
  // The AI names the hook's kind in lower case ("mito"); a fact's value starts as the others do.
  if (piece.hook_type && written) {
    const kind = piece.hook_type.trim();
    facts.push({ name: say("cntp.fact_hook_type"), value: kind.charAt(0).toLocaleUpperCase("pt-BR") + kind.slice(1) });
  }

  const examples = piece.origin === "atendimento" ? (piece.examples ?? []) : [];
  const origin =
    piece.origin === "pessoa"
      ? say("cntp.origin_person")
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
        }
      : null;

  const address = piece.network ? board.settings?.[piece.network] : null;
  const publish =
    piece.status === "aguardando" && board.may.act && piece.network
      ? {
          title: say("cntp.publish_title", { where: say(`where.${piece.network}`) }),
          imageLine: say("cntp.step_image_line"),
          caption: piece.caption ?? "",
          postLine: address ? say("cntp.step_post", { address }) : null,
          linkHint: say("cntp.link_hint", { network: say(`network.${piece.network}`) }),
        }
      : null;

  return {
    id: piece.id,
    heading: say(`cntp.title_${piece.status}`),
    title: piece.title,
    standing: standingWords(standing, today, say),
    turn: standing.turn,
    facts,
    origin: { line: origin, examples },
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
    acts: {
      drop: board.may.act && open ? say(piece.status === "ideia" ? "cntp.drop_idea" : "cntp.drop") : null,
      validateNow:
        board.may.act && piece.status === "em_fila" && written && !pending && piece.planned_on
          ? say("cntp.validate_now_line", { day: sentenceDay(artDayOf(piece.planned_on), today, say) })
          : null,
      change: board.may.act && open && written && !pending && piece.status !== "ideia",
    },
  };
}
