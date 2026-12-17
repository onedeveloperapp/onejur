// The team's rooms (docs/PLANO.md F4, /atendimento/salas; parity AT-055): the rooms the reader is in (and, for who
// manages them, every room of the firm), in use or archived, each with what waits for them; the room chosen with its
// messages and the field to write, which may cite people of the room; who manages creates rooms and chooses who is in
// in the side panel, archives with why and brings back from the room's "⋯", and the outcome is said above the list.
// The page follows the database (the mark salas).
import { DotsThreeIcon, UsersThreeIcon, XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  atendimentoHour as hour,
  atendimentoRefusals,
  atendimentoWords as t,
  readRooms,
} from "../../../../../domains/atendimento/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu } from "../../../../../ui/acts-menu.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { archiveRoomAction } from "./actions.ts";
import { RoomEditor, RoomPoster } from "./rooms-island.tsx";

export const metadata = { title: t("rooms.title") };

type Params = Record<string, string | string[] | undefined>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const VIEWS = ["em_uso", "arquivadas"] as const;
type View = (typeof VIEWS)[number];
const CLOSE_ICON = <XIcon size={22} aria-hidden />;

function hrefOf(view: View, room: string | null): string {
  const next = new URLSearchParams();
  if (view === "arquivadas") next.set("ver", "arquivadas");
  if (room) next.set("sala", room);
  const text = next.toString();
  return text ? `/atendimento/salas?${text}` : "/atendimento/salas";
}

export default async function RoomsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const open = UUID.test(one(params.sala)) ? one(params.sala) : null;
  const done = ["criada", "salva"].includes(one(params.feito)) ? (one(params.feito) as "criada" | "salva") : null;
  const header = (
    <PageHeader
      title={t("rooms.title")}
      hint={t("rooms.hint")}
      aside={
        <Link href="/atendimento" className="text-primary text-sm font-semibold">
          {t("rooms.back")}
        </Link>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readRooms(claims, open).catch(() => null);
  if (!read || !read.viewer.ok || !read.view) {
    return (
      <>
        {header}
        <CardFailed what={t("rooms.what")} />
      </>
    );
  }
  const { manages, people, rooms, room } = read.view;
  const words = {
    new: t("rooms.new"),
    edit: t("rooms.edit"),
    name: t("rooms.name"),
    members: t("rooms.members"),
    save: t("rooms.save"),
    saving: t("rooms.saving"),
    close: t("rooms.close"),
    write: t("rooms.write"),
    send: t("rooms.send"),
    cite: t("rooms.cite"),
    failed: t("error.failed"),
  };
  const errors = atendimentoRefusals([
    "room_name_invalid",
    "room_not_found",
    "room_archived",
    "reason_required",
    "message_invalid",
  ]);
  const chosen = rooms.find((r) => r.id === open) ?? null;
  // The view follows what was asked, or the room opened: an archived room opens among the archived.
  const view: View = one(params.ver) === "arquivadas" || chosen?.archived ? "arquivadas" : "em_uso";
  const anyArchived = rooms.some((r) => r.archived);
  const shown = rooms.filter((r) => r.archived === (view === "arquivadas"));
  const newRoom = manages ? (
    <RoomEditor room={null} people={people} words={words} errors={errors} closeIcon={CLOSE_ICON} />
  ) : undefined;
  return (
    <>
      {header}
      {rooms.length === 0 ? (
        <Card>
          <EmptyState
            illustration="conversas"
            title={t("rooms.empty_title")}
            line={manages ? t("rooms.empty_line") : t("rooms.empty_member")}
            action={newRoom}
          />
        </Card>
      ) : (
        <>
          {done && chosen ? (
            <Notice tone="success">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{t(done === "criada" ? "rooms.created" : "rooms.saved", { name: chosen.name })}</span>
                <Link href={hrefOf(view, chosen.id)} className="text-primary font-semibold">
                  {t("rooms.close")}
                </Link>
              </span>
            </Notice>
          ) : null}
          {anyArchived ? (
            <nav aria-label={t("rooms.views")} className={cn("flex flex-wrap gap-2", room ? "hidden lg:flex" : "")}>
              {VIEWS.map((v) => (
                <Link
                  key={v}
                  href={hrefOf(v, null)}
                  aria-current={v === view ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
                    v === view
                      ? "border-primary bg-primary-tint text-text-primary"
                      : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
                  )}
                >
                  {t(`rooms.view.${v}`)}
                  <span className="text-text-muted ml-1.5 font-normal">
                    {rooms.filter((r) => r.archived === (v === "arquivadas")).length}
                  </span>
                </Link>
              ))}
            </nav>
          ) : null}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <Card className={cn("min-w-0 p-0 lg:self-start", room ? "hidden lg:flex" : "")}>
              {shown.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    illustration="conversas"
                    title={t("rooms.none_in_use_title")}
                    line={t("rooms.none_in_use_line")}
                    action={newRoom}
                  />
                </div>
              ) : (
                <ul className="divide-grey-100 m-0 flex list-none flex-col divide-y p-0">
                  {shown.map((r) => (
                    <li key={r.id} className="min-w-0">
                      <Link
                        href={hrefOf(view, r.id)}
                        aria-current={r.id === open ? "page" : undefined}
                        className={cn(
                          "flex min-w-0 flex-col gap-1 px-4 py-3 no-underline",
                          r.id === open ? "bg-primary-tint" : "hover:bg-grey-25",
                        )}
                      >
                        <span className="flex min-w-0 items-center justify-between gap-2">
                          <span className="text-text-primary min-w-0 truncate font-semibold">{r.name}</span>
                          {r.waiting > 0 ? (
                            <Chip tone="primary">
                              {r.waiting === 1 ? t("rooms.waiting_one") : t("rooms.waiting", { count: r.waiting })}
                            </Chip>
                          ) : null}
                        </span>
                        {r.archived ? (
                          <span className="text-text-muted text-xs [overflow-wrap:anywhere]">
                            {t("rooms.archived", { reason: r.archive_reason ?? "" })}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {manages && shown.length > 0 && view === "em_uso" ? (
                <div className="border-grey-100 border-t p-4">{newRoom}</div>
              ) : null}
            </Card>
            {room && chosen ? (
              <Card className="min-w-0">
                <div className="flex flex-col gap-1">
                  <Link
                    href={hrefOf(view, null)}
                    className="text-text-secondary-dark text-sm font-semibold no-underline lg:hidden"
                  >
                    {t("rooms.title")}
                  </Link>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-text-primary-dark min-w-0 text-lg font-bold [overflow-wrap:anywhere]">
                      {room.name}
                    </h2>
                    {manages ? (
                      <span className="flex flex-wrap items-center gap-1">
                        {chosen.archived ? null : (
                          <RoomEditor
                            room={{ id: chosen.id, name: chosen.name, members: chosen.members ?? [] }}
                            people={people}
                            words={words}
                            errors={errors}
                            closeIcon={CLOSE_ICON}
                          />
                        )}
                        <ActsMenu
                          label={t("rooms.acts", { name: chosen.name })}
                          icon={<DotsThreeIcon size={22} weight="bold" aria-hidden />}
                          acts={[
                            chosen.archived
                              ? {
                                  key: "restore",
                                  label: t("rooms.restore"),
                                  title: t("rooms.restore_title", { name: chosen.name }),
                                  line: t("rooms.restore_line"),
                                  run: archiveRoomAction.bind(null, chosen.id, false),
                                  outcome: { title: t("rooms.restored_done"), line: t("rooms.restored_done_line") },
                                }
                              : {
                                  key: "archive",
                                  label: t("rooms.archive"),
                                  title: t("rooms.archive_title", { name: chosen.name }),
                                  line: t("rooms.archive_line"),
                                  confirm: t("rooms.archive"),
                                  note: { label: t("rooms.archive_reason"), minLength: 3, maxLength: 300 },
                                  run: archiveRoomAction.bind(null, chosen.id, true),
                                  outcome: { title: t("rooms.archived_done"), line: t("rooms.archived_done_line") },
                                },
                          ]}
                          words={{
                            back: t("notices.back"),
                            confirm: t("notices.confirm"),
                            save: t("notices.confirm"),
                            working: t("notices.working"),
                            failed: t("error.failed"),
                            errors,
                          }}
                        />
                      </span>
                    ) : null}
                  </div>
                </div>
                {room.messages.length === 0 ? (
                  <p className="text-text-muted text-sm">{t("rooms.empty_room")}</p>
                ) : (
                  <ol className="m-0 flex list-none flex-col gap-3 p-0 py-2">
                    {room.messages.map((m) => (
                      <li key={m.id} className={cn("flex flex-col gap-0.5", m.mine ? "items-end" : "items-start")}>
                        <span
                          className={cn(
                            "max-w-[85%] rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line",
                            m.mine ? "bg-primary-tint" : "bg-grey-50",
                          )}
                        >
                          {m.body}
                        </span>
                        <span className="text-text-muted text-xs">
                          {[m.by ?? t("rooms.by_left"), hour(m.at)].join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                {room.archived ? (
                  <p className="text-text-muted text-sm [overflow-wrap:anywhere]">
                    {t("rooms.archived", { reason: chosen.archive_reason ?? "" })}
                  </p>
                ) : (
                  <RoomPoster
                    room={room.id}
                    waiting={chosen.waiting}
                    people={people.filter((p) => (chosen.members ?? []).includes(p.id))}
                    words={words}
                    errors={errors}
                  />
                )}
              </Card>
            ) : (
              <Card className="hidden min-w-0 lg:flex">
                {/* As the inbox's reading pane: the drawing while there are rooms to pick, never beside the list's own. */}
                <EmptyState
                  {...(shown.length > 0 && !(open && chosen && chosen.in === false)
                    ? { illustration: "conversas" as const }
                    : { icon: <UsersThreeIcon size={28} /> })}
                  title={open && chosen && chosen.in === false ? t("rooms.not_in") : t("rooms.pick")}
                  className="flex-1 justify-center"
                />
              </Card>
            )}
          </div>
        </>
      )}
      <LiveTopics topics={["salas"]} />
    </>
  );
}
