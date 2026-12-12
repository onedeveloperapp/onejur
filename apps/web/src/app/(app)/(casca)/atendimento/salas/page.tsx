// The team's rooms (docs/PLANO.md F4, /atendimento/salas; parity AT-055): the rooms the reader is in (and, for who
// manages them, every room of the firm), each with what waits for them; the room chosen with its messages and the
// field to write, which may cite people of the room; who manages creates rooms, chooses who is in, archives with why
// and brings back. The page follows the database (the mark salas).
import { UsersThreeIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  atendimentoHour as hour,
  atendimentoRefusals,
  atendimentoWords as t,
  readRooms,
} from "../../../../../domains/atendimento/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { RoomArchive, RoomEditor, RoomPoster } from "./rooms-island.tsx";

export const metadata = { title: t("rooms.title") };

type Params = Record<string, string | string[] | undefined>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export default async function RoomsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const asked = (await searchParams).sala;
  const open = typeof asked === "string" && UUID.test(asked) ? asked : null;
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
    cancel: t("rooms.cancel"),
    archive: t("rooms.archive"),
    archiveLine: t("rooms.archive_line"),
    reason: t("rooms.archive_reason"),
    restore: t("rooms.restore"),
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
  return (
    <>
      {header}
      {rooms.length === 0 ? (
        <Card>
          <EmptyState
            icon={<UsersThreeIcon size={32} />}
            title={t("rooms.empty_title")}
            line={manages ? t("rooms.empty_line") : t("rooms.empty_member")}
            action={manages ? <RoomEditor room={null} people={people} words={words} errors={errors} /> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
          <Card className={cn("p-0", room ? "hidden lg:flex" : "")}>
            <ul className="divide-grey-100 flex flex-col divide-y">
              {rooms.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/atendimento/salas?sala=${r.id}`}
                    aria-current={r.id === open ? "page" : undefined}
                    className={cn(
                      "flex flex-col gap-1 px-4 py-3 no-underline",
                      r.id === open ? "bg-primary-tint" : "hover:bg-grey-25",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-text-primary truncate font-semibold">{r.name}</span>
                      {r.waiting > 0 ? <Chip tone="primary">{t("rooms.waiting", { count: r.waiting })}</Chip> : null}
                    </span>
                    {r.archived ? (
                      <span className="text-text-muted text-xs">
                        {t("rooms.archived", { reason: r.archive_reason ?? "" })}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
            {manages ? (
              <div className="border-grey-100 border-t p-4">
                <RoomEditor room={null} people={people} words={words} errors={errors} />
              </div>
            ) : null}
          </Card>
          {room && chosen ? (
            <Card className="min-h-[24rem]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="flex flex-col">
                  <Link href="/atendimento/salas" className="text-text-secondary-dark text-xs no-underline lg:hidden">
                    {t("rooms.title")}
                  </Link>
                  <h2 className="text-text-primary-dark text-lg font-bold">{room.name}</h2>
                </span>
                {manages ? (
                  <span className="flex flex-wrap gap-2">
                    <RoomEditor
                      room={{ id: chosen.id, name: chosen.name, members: chosen.members ?? [] }}
                      people={people}
                      words={words}
                      errors={errors}
                    />
                    <RoomArchive room={chosen.id} archived={chosen.archived} words={words} errors={errors} />
                  </span>
                ) : null}
              </div>
              {room.messages.length === 0 ? (
                <p className="text-text-muted text-sm">{t("rooms.empty_room")}</p>
              ) : (
                <ol className="flex flex-1 flex-col gap-3 py-2">
                  {room.messages.map((m) => (
                    <li key={m.id} className={cn("flex flex-col gap-0.5", m.mine ? "items-end" : "items-start")}>
                      <span
                        className={cn(
                          "max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-line",
                          m.mine ? "bg-primary-tint" : "bg-grey-50",
                        )}
                      >
                        {m.body}
                      </span>
                      <span className="text-text-muted text-xs">
                        {m.by ?? ""} · {hour(m.at)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {room.archived ? (
                <p className="text-text-muted text-sm">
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
          ) : open && chosen && chosen.in === false ? (
            <Card className="hidden min-h-[24rem] items-center justify-center lg:flex">
              <p className="text-text-muted text-sm">{t("rooms.not_in")}</p>
            </Card>
          ) : (
            <Card className="hidden min-h-[24rem] items-center justify-center lg:flex">
              <p className="text-text-muted text-sm">{t("rooms.pick")}</p>
            </Card>
          )}
        </div>
      )}
      <LiveTopics topics={["salas"]} />
    </>
  );
}
