// The Conteúdo (docs/PLANO.md F12; parity MK-039 to MK-054; the canvases of the Conteúdo and of the Artes agreed on
// 2026-12-07): the firm's posts, from the questions that reach its attendance to a lawyer's approval. OneJur reads the
// questions, plans the weeks, writes each pauta, checks it by the OAB's rule and draws its art in the firm's brand; a
// person only decides what only a person decides. For
// any person of the firm (a support visit only reads): the first time, who decides for the firm answers the settings in
// place or sets them aside ("Agora não"); then "Só você decide" (the approvals for a lawyer who may, the publications)
// beside "O que o OneJur fez esta semana", and the board, where OneJur moves the pieces and nobody drags. The pieces of
// the firm's own areas show by default; a module's area only once a person chooses it (`?area=`). A piece opens its
// panel by the address (`?peca=`, also from the bell, the agenda and the home), the settings by `?ajustes=1`, and a
// piece asked for in a person's own words by `?pedir=1` (MK-082), with the next free day proposed. A read that failed
// is said, never drawn as empty. The page follows the firm's Conteúdo by itself (the mark `conteudo`).
import {
  GearSixIcon,
  KanbanIcon,
  NewspaperClippingIcon,
  PlusIcon,
  RobotIcon,
  SealCheckIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  ContentBoard,
  ContentPieceGone,
  ContentPiecePanel,
  ContentRequestPanel,
  ContentSettingsPanel,
  type ContentSettingsSave,
  type ContentTile,
} from "../../../../../domains/marketing/client.ts";
import {
  brasiliaDay,
  cardDay,
  CONTENT_COLUMNS,
  contentAddressOf,
  contentDidLines,
  contentHref,
  contentWaits,
  didWords,
  marketingHas,
  marketingIslandWords,
  marketingWords as t,
  pieceStanding,
  piecePanelView,
  pieceArtToDraw,
  readContent,
  requestDay,
  sentenceDay,
  slideWords,
  standingWords,
  type ContentAddress,
  type ContentBoardRead,
  type ContentPieceRead,
} from "../../../../../domains/marketing/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { boardWords } from "../../../../../ui/board-words.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { MarketingTabs } from "../marketing-tabs.tsx";
import {
  approvePieceAction,
  artThemeAction,
  askArtAction,
  changePieceAction,
  declineContentAction,
  dropPieceAction,
  publishPieceAction,
  requestPieceAction,
  saveSettingsAction,
} from "./actions.ts";

export const metadata = { title: t("cnt.title") };

const PANEL_HEADS = ["cntp.", "arte.", "cnts.no_lawyer_go", "error."];
const SETTINGS_HEADS = ["cnts.", "error."];
const REQUEST_HEADS = ["cntr.", "format.", "network.", "error."];
/** Where a lawyer registers their OAB: the first card of their professional settings. */
const REGISTER_HREF = "/settings/atuacao";

/** A key built from data, said by the catalog; nothing when it has none. */
const say = (key: string, values?: Record<string, string | number>) => (marketingHas(key) ? t(key, values) : "");

/** A day as a person reads it in a sentence: "sexta-feira, 19/12/2099". */
const longDay = (iso: string): string =>
  `${new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`))}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** The settings the panel opens with: the firm's, or the platform's first proposal. */
function settingsOf(board: ContentBoardRead): ContentSettingsSave {
  const saved = board.settings;
  return {
    instagram: saved?.instagram ?? null,
    linkedin: saved?.linkedin ?? null,
    youtube: saved?.youtube ?? null,
    perWeek: saved?.per_week ?? 3,
    approvers: saved?.approvers ?? "any_lawyer",
    approverIds: saved?.approver_ids ?? [],
    areaIds: saved?.area_ids ?? null,
  };
}

/** The piece's tile on the board: what it is, its area and day, why it is there, and where it stands. */
function tileOf(piece: ContentPieceRead, address: ContentAddress, today: string): ContentTile {
  const standing = pieceStanding(piece, today);
  const kind =
    piece.format && piece.network && piece.status !== "ideia"
      ? say("cntb.kind_piece", { format: say(`format.${piece.format}`), network: say(`network.${piece.network}`) })
      : say(`cntb.kind_${piece.origin}`);
  const day = piece.planned_on ? cardDay(piece.planned_on, today, say) : null;
  const why =
    piece.asked > 0
      ? piece.asked === 1
        ? say("cntb.why_asked_one")
        : say("cntb.why_asked", { count: piece.asked })
      : piece.origin === "roteiro"
        ? say("cntb.why_script")
        : piece.origin === "pessoa"
          ? say("cntb.why_person")
          : null;
  return {
    id: piece.id,
    column: piece.status,
    label: piece.title,
    locked: standing.turn === "onejur",
    kind,
    meta: [piece.area_name, day].filter(Boolean).join(" · "),
    why,
    standing: standingWords(standing, today, say),
    turn: standing.turn,
    href: contentHref(address, { piece: piece.id }),
    art: (() => {
      const drawn = pieceArtToDraw(piece);
      const first = drawn?.art.slides[0];
      return drawn && first ? { ...drawn, label: say("arte.thumb", { words: slideWords(first) }) } : null;
    })(),
  };
}

/** The areas to choose: the firm's own together by default, then each area by name. */
function AreaFilter({ board, address }: { board: ContentBoardRead; address: ContentAddress }) {
  const chips = [
    { id: null, name: t("cnt.area_own") },
    ...board.areas.map((area) => ({ id: area.id as string | null, name: area.name })),
  ];
  return (
    <nav aria-label={t("cnt.areas_label")} className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => {
        const chosen = chip.id === address.area;
        return (
          <Link
            key={chip.id ?? "proprias"}
            href={contentHref(address, { area: chip.id, piece: null, settings: false })}
            aria-current={chosen ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold no-underline",
              chosen ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100 text-text-primary",
            )}
          >
            {chip.name}
          </Link>
        );
      })}
    </nav>
  );
}

/** What only a person decides: the approvals, to a lawyer who may approve, and the publications. */
function Waits({
  board,
  address,
  today,
  readOnly,
}: {
  board: ContentBoardRead;
  address: ContentAddress;
  today: string;
  readOnly: boolean;
}) {
  if (readOnly) return null;
  const waits = contentWaits(board.pieces);
  const approve = board.may.approve ? waits.approve : [];
  const publish = board.may.act ? waits.publish : [];
  if (approve.length === 0 && publish.length === 0) return null;
  const dayOf = (piece: ContentPieceRead) => (piece.planned_on ? sentenceDay(piece.planned_on, today, say) : "");
  const firstApprove = approve[0];
  const firstPublish = publish[0];
  return (
    <Card className="lg:col-span-3">
      <CardTitle icon={<SealCheckIcon size={22} aria-hidden />}>{t("cnt.waits_title")}</CardTitle>
      <ul className="m-0 flex list-none flex-col p-0">
        {firstApprove ? (
          <li className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0">
            <span className="text-text-primary min-w-0 flex-1 basis-64 text-sm">
              {approve.length === 1
                ? t("cnt.approve_one", { day: dayOf(firstApprove) })
                : t("cnt.approve", { count: approve.length, day: dayOf(firstApprove) })}
            </span>
            <ButtonLink
              href={contentHref(address, { piece: firstApprove.id })}
              variant="outline"
              size="sm"
              scroll={false}
            >
              {approve.length === 1 ? t("cnt.approve_action") : t("cnt.approve_action_first")}
            </ButtonLink>
          </li>
        ) : null}
        {firstPublish ? (
          <li className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0">
            <span className="text-text-primary min-w-0 flex-1 basis-64 text-sm">
              {publish.length === 1
                ? t("cnt.publish_one", { where: say(`where.${firstPublish.network}`), day: dayOf(firstPublish) })
                : t("cnt.publish", {
                    count: publish.length,
                    where: say(`where.${firstPublish.network}`),
                    day: dayOf(firstPublish),
                  })}
            </span>
            <ButtonLink
              href={contentHref(address, { piece: firstPublish.id })}
              variant="outline"
              size="sm"
              scroll={false}
            >
              {t("cnt.publish_action")}
            </ButtonLink>
          </li>
        ) : null}
      </ul>
    </Card>
  );
}

/** What OneJur did this week, from its ledger; and the last reading of an area, when it did not end. */
function Did({ board, wide }: { board: ContentBoardRead; wide: boolean }) {
  const lines = contentDidLines(board.did);
  const failed = board.reading?.state === "failed" ? board.reading : null;
  return (
    <Card className={wide ? "lg:col-span-5" : "lg:col-span-2"}>
      <CardTitle icon={<RobotIcon size={22} aria-hidden />} hint={t("cnt.did_hint")}>
        {t("cnt.did_title")}
      </CardTitle>
      {lines.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {lines.map((line) => (
            <li key={line.key} className="flex items-start gap-2 text-sm">
              <span aria-hidden className="bg-success mt-1.5 size-2 shrink-0 rounded-full" />
              <span className="text-text-primary">{didWords(line, say)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-secondary-dark m-0 flex items-start gap-2 text-sm">
          <span aria-hidden className="bg-primary mt-1.5 size-2 shrink-0 rounded-full" />
          {t("cnt.did_none")}
        </p>
      )}
      {failed ? <Notice tone="warning">{t("cnt.reading_failed", { area: failed.area_name })}</Notice> : null}
    </Card>
  );
}

/** The board, or what is said when it holds nothing in the view chosen. */
function Pieces({
  board,
  address,
  today,
  manages,
  askHref,
}: {
  board: ContentBoardRead;
  address: ContentAddress;
  today: string;
  /** Who manages the account, who gives the areas in the setup's step. */
  manages: boolean;
  /** Where a person asks for a piece in their own words; null for who may not (a support visit). */
  askHref: string | null;
}) {
  if (board.areas.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<KanbanIcon size={32} />}
          title={t("cnt.empty_areas_title")}
          line={t("cnt.empty_areas_line")}
          action={
            manages ? (
              <ButtonLink href="/configurar?passo=operacao" variant="outline" size="sm">
                {t("empty.areas_action")}
              </ButtonLink>
            ) : undefined
          }
        />
      </Card>
    );
  }
  if (board.pieces.length === 0) {
    const area = address.area ? board.areas.find((one) => one.id === address.area) : null;
    const onlyModules = !address.area && board.areas.every((one) => !one.own);
    const readNothing = !address.area && board.did.areas > 0 && board.did.topics === 0;
    return (
      <Card>
        <EmptyState
          icon={<NewspaperClippingIcon size={32} />}
          title={
            area
              ? t("cnt.empty_area_title", { area: area.name })
              : onlyModules
                ? t("cnt.empty_module_title")
                : readNothing
                  ? t("cnt.empty_read_title")
                  : t("cnt.empty_title")
          }
          line={onlyModules ? t("cnt.empty_module_line") : readNothing ? t("cnt.empty_read_line") : t("cnt.empty_line")}
          action={
            askHref ? (
              <ButtonLink href={askHref} variant="outline" size="sm" scroll={false}>
                {t("cntr.open")}
              </ButtonLink>
            ) : undefined
          }
        />
      </Card>
    );
  }
  // "Produzindo" is where a piece waits for its art: until the Artes come, nothing goes there, and the column is drawn
  // only for a piece that is in it.
  const columns = CONTENT_COLUMNS.filter(
    (column) => column !== "produzindo" || board.pieces.some((piece) => piece.status === "produzindo"),
  ).map((column) => ({ key: column, title: say(`cntb.col_${column}`) }));
  return (
    <ContentBoard
      label={t("cntb.label")}
      columns={columns}
      tiles={board.pieces.map((piece) => tileOf(piece, address, today))}
      legend={[
        { turn: "person", text: t("cntb.legend_person") },
        { turn: "onejur", text: t("cntb.legend_onejur") },
        { turn: "done", text: t("cntb.legend_done") },
      ]}
      words={boardWords()}
    />
  );
}

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const address = contentAddressOf(await searchParams);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readContent(claims, address.area).catch(() => null);
  const header = <PageHeader title={t("cnt.title")} hint={t("cnt.hint")} aside={<LiveLine words={liveWords()} />} />;
  const tabs = <MarketingTabs current="conteudo" area={address.area} month={null} />;
  if (!read?.viewer.ok || !read.board) {
    return (
      <>
        {header}
        {tabs}
        <CardFailed what={t("cnt.what")} />
      </>
    );
  }
  const board = read.board;
  const readOnly = Boolean(read.viewer.visit);
  const decides = board.may.settings && !readOnly;
  const lawyer = !readOnly && (read.viewer.firm_function === "socio" || read.viewer.firm_function === "advogado");
  const today = brasiliaDay(new Date());
  const settings = board.settings;
  const setUp = Boolean(settings?.since);
  const closeHref = contentHref(address, { piece: null, settings: false, request: false });
  const settingsPanel = (first: boolean) => (
    <ContentSettingsPanel
      first={first}
      initial={settingsOf(board)}
      areas={board.areas.map((area) => ({ id: area.id, name: area.name }))}
      lawyers={board.lawyers}
      closeHref={closeHref}
      registerHref={lawyer ? REGISTER_HREF : null}
      save={saveSettingsAction}
      decline={first && !settings?.off_at ? declineContentAction : null}
      words={marketingIslandWords(SETTINGS_HEADS)}
    />
  );

  // The first time: who decides for the firm answers in place, or sets it aside; anybody else is told who does.
  if (!setUp) {
    const declined = Boolean(settings?.off_at);
    return (
      <>
        {header}
        {tabs}
        <Card>
          {decides && !declined ? (
            <>
              <CardTitle icon={<GearSixIcon size={22} aria-hidden />}>{t("cnt.first_title")}</CardTitle>
              <p className="text-text-secondary-dark m-0 text-sm">{t("cnt.first_line")}</p>
              {settingsPanel(true)}
            </>
          ) : (
            <EmptyState
              icon={<GearSixIcon size={32} />}
              title={declined ? t("cnt.off_title") : t("cnt.unset_title")}
              line={declined ? (decides ? t("cnt.off_line") : t("cnt.unset_line")) : t("cnt.unset_line")}
              action={
                decides ? (
                  <ButtonLink
                    href={contentHref(address, { settings: true })}
                    variant="outline"
                    size="sm"
                    scroll={false}
                  >
                    {t("cnt.settings_open")}
                  </ButtonLink>
                ) : undefined
              }
            />
          )}
        </Card>
        {declined && decides && address.settings ? settingsPanel(false) : null}
        <LiveTopics topics={["conteudo"]} />
      </>
    );
  }

  const networks =
    settings?.instagram && settings.linkedin
      ? t("cnt.networks_both")
      : settings?.instagram
        ? t("network.instagram")
        : t("network.linkedin");
  const perWeek =
    settings?.per_week === 1 ? t("cnt.per_week_one") : t("cnt.per_week", { count: settings?.per_week ?? 3 });
  const waits = <Waits board={board} address={address} today={today} readOnly={readOnly} />;
  const hasWaits =
    !readOnly &&
    ((board.may.approve && board.pieces.some((piece) => piece.status === "em_validacao")) ||
      (board.may.act && board.pieces.some((piece) => piece.status === "aguardando")));
  const opened = address.piece ? (board.pieces.find((piece) => piece.id === address.piece) ?? null) : null;
  const askHref = board.may.act && !readOnly ? contentHref(address, { request: true }) : null;
  // An empty board says it with the same action in its empty state, so the head leaves it there.
  const emptyAsks = board.areas.length > 0 && board.pieces.length === 0;
  const proposed = requestDay(today, board.taken, settings?.per_week ?? 3);
  const firmNetworks = (["instagram", "linkedin"] as const).filter((network) => Boolean(settings?.[network]));

  return (
    <>
      {header}
      {tabs}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary-dark m-0 text-sm">{`${perWeek} · ${networks}`}</p>
        <span className="flex flex-wrap items-center gap-2">
          {askHref && !emptyAsks ? (
            <ButtonLink href={askHref} variant="outline" size="sm" scroll={false}>
              <PlusIcon size={16} aria-hidden />
              {t("cntr.open")}
            </ButtonLink>
          ) : null}
          {decides ? (
            <ButtonLink href={contentHref(address, { settings: true })} variant="outline" size="sm" scroll={false}>
              {t("cnt.settings_open")}
            </ButtonLink>
          ) : null}
        </span>
      </div>
      {board.areas.length > 1 || board.areas.some((area) => !area.own) || address.area ? (
        <AreaFilter board={board} address={address} />
      ) : null}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        {hasWaits ? waits : null}
        <Did board={board} wide={!hasWaits} />
      </div>
      <Pieces
        board={board}
        address={address}
        today={today}
        manages={!readOnly && (read.viewer.role === "owner" || read.viewer.role === "admin")}
        askHref={askHref}
      />
      {address.piece ? (
        opened ? (
          <ContentPiecePanel
            key={`${opened.id}-${opened.written_at ?? ""}`}
            view={piecePanelView(opened, board, today, say)}
            closeHref={closeHref}
            actions={{
              approve: approvePieceAction.bind(null, opened.id),
              change: changePieceAction.bind(null, opened.id),
              publish: publishPieceAction.bind(null, opened.id),
              artNow: askArtAction.bind(null, opened.id),
              theme: artThemeAction.bind(null, opened.id),
              drop: dropPieceAction.bind(null, opened.id),
            }}
            lawyer={lawyer}
            words={marketingIslandWords(PANEL_HEADS)}
          />
        ) : (
          <ContentPieceGone closeHref={closeHref} words={marketingIslandWords(["cntp."])} />
        )
      ) : null}
      {address.settings && decides && !address.piece ? settingsPanel(false) : null}
      {address.request && askHref && !address.piece && !address.settings ? (
        <ContentRequestPanel
          networks={firmNetworks}
          areas={board.request_areas.map((area) => ({ id: area.id, name: area.name }))}
          area={address.area}
          today={today}
          taken={board.taken}
          proposed={proposed}
          proposedWords={proposed ? longDay(proposed) : null}
          closeHref={closeHref}
          ask={requestPieceAction}
          words={marketingIslandWords(REQUEST_HEADS)}
        />
      ) : null}
      <LiveTopics topics={["conteudo"]} />
    </>
  );
}
