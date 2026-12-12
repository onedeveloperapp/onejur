// The attendance (docs/PLANO.md F4; parity AT-013, AT-020): the conversations of the firm's WhatsApp, the newest first,
// by view (all, with the team, with OneJur), each with who it is, its last message, what is new and who holds it; and
// the conversation chosen, its messages with who wrote each (the client, a person of the firm, OneJur, the firm's
// phone) and where each stands, the window to write freely and, with a person, the field to write. With no number
// connected, it says where to connect it. The page follows the database (the mark conversas).
import { ChatsCircleIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  INBOX_VIEWS,
  atendimentoHas as has,
  atendimentoHour as hour,
  atendimentoPhone as phone,
  atendimentoRefusals,
  atendimentoWhen as when,
  atendimentoWords as t,
  meetingLine,
  readInbox,
  type ConversationRow,
  type InboxView,
  type QuickReplies,
  type Thread,
  type ThreadMessage,
} from "../../../../domains/atendimento/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { Composer } from "./composer.tsx";

export const metadata = { title: t("inbox.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function hrefOf(view: InboxView, conversation: string | null) {
  const next = new URLSearchParams();
  if (view !== "todas") next.set("ver", view);
  if (conversation) next.set("c", conversation);
  const text = next.toString();
  return text ? `/atendimento?${text}` : "/atendimento";
}

function holderWords(holder: ConversationRow["holder"], heldBy: string | null): string {
  if (holder === "person")
    return heldBy ? t("inbox.holder.person", { name: heldBy }) : t("inbox.holder.person_unknown");
  return t(`inbox.holder.${holder}`);
}

function authorWords(message: ThreadMessage): string {
  if (message.author === "person") return message.by ?? t("inbox.holder.person_unknown");
  const key = `inbox.author.${message.author}`;
  return has(key) ? t(key) : t("inbox.author.client");
}

function body(message: ThreadMessage): string {
  if (message.body) return message.body;
  return t("inbox.kind.other", { kind: message.kind });
}

function Message({ message }: { message: ThreadMessage }) {
  const mine = message.direction === "out";
  const state = `inbox.state.${message.state}`;
  return (
    <li className={cn("flex flex-col gap-0.5", mine ? "items-end" : "items-start")}>
      <span
        className={cn(
          "max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-line",
          mine ? "bg-primary-tint text-text-primary" : "bg-grey-50 text-text-primary",
        )}
      >
        {body(message)}
      </span>
      <span className="text-text-muted text-xs">
        {authorWords(message)} · {hour(message.at)}
        {mine && has(state) ? ` · ${t(state)}` : ""}
      </span>
    </li>
  );
}

type Item =
  { kind: "message"; at: string; message: ThreadMessage } | { kind: "note"; at: string; note: Thread["notes"][number] };

function Conversation({ view, thread, quick }: { view: InboxView; thread: Thread; quick: QuickReplies | null }) {
  const items: Item[] = [
    ...thread.messages.map((message): Item => ({ kind: "message", at: message.at, message })),
    ...thread.notes.map((note): Item => ({ kind: "note", at: note.at, note })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const name = thread.name ?? phone(thread.wa_id);
  const open = thread.window_until !== null && thread.number_active;
  return (
    <Card className="min-h-[28rem]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex flex-col">
          <Link href={hrefOf(view, null)} className="text-text-secondary-dark text-xs no-underline lg:hidden">
            {t("inbox.back")}
          </Link>
          <h2 className="text-text-primary-dark text-lg font-bold">{name}</h2>
          <span className="text-text-muted text-xs">{phone(thread.wa_id)}</span>
        </span>
        <span className="flex flex-wrap gap-2">
          <Chip tone={thread.holder === "onejur" ? "primary" : "neutral"}>
            {holderWords(thread.holder, thread.held_by)}
          </Chip>
          {thread.stopped ? <Chip tone="warning">{t("inbox.stopped")}</Chip> : null}
        </span>
      </div>
      {thread.cases.length > 0 ? (
        <p className="flex flex-wrap gap-2 text-sm">
          {thread.cases.map((kase) => (
            <Link key={kase.id} href={`/casos/${kase.id}`} className="text-primary font-semibold">
              {t("inbox.case", { number: kase.number })}
            </Link>
          ))}
        </p>
      ) : null}
      {thread.meeting ? (
        <p className="bg-primary-tint text-text-primary rounded-md px-3 py-2 text-sm">{meetingLine(thread.meeting)}</p>
      ) : null}
      {thread.waits_team ? (
        <p className="bg-warning-tint text-text-primary rounded-md px-3 py-2 text-sm">
          {t("inbox.waits_team", { reason: thread.waits_team.reason })}
        </p>
      ) : null}
      <ol className="flex flex-1 flex-col gap-3 py-2">
        {items.map((item) =>
          item.kind === "message" ? (
            <Message key={item.message.id} message={item.message} />
          ) : (
            <li key={item.note.id} className="flex flex-col items-center gap-0.5">
              <span className="bg-warning-tint text-text-primary max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-line">
                {item.note.body}
              </span>
              <span className="text-text-muted text-xs">
                {t("inbox.note_by", { name: item.note.by ?? t("inbox.holder.person_unknown") })} · {hour(item.note.at)}
              </span>
            </li>
          ),
        )}
      </ol>
      <p className="text-text-muted text-xs">
        {open && thread.window_until
          ? t("inbox.window_until", { when: when(thread.window_until) })
          : t("inbox.window_closed")}
      </p>
      {thread.draft ? (
        <div className="bg-primary-tint flex flex-col gap-0.5 rounded-md px-3 py-2 text-sm">
          <span className="text-text-primary font-semibold">{t("inbox.draft")}</span>
          <span className="text-text-secondary-dark">{t(`inbox.draft_why.${thread.draft.why ?? "approval"}`)}</span>
        </div>
      ) : null}
      <Composer
        key={thread.draft?.at ?? thread.id}
        draft={thread.draft?.text ?? null}
        unread={thread.unread}
        replies={quick?.replies ?? []}
        people={quick?.people ?? []}
        conversation={thread.id}
        canWrite={open}
        holder={thread.holder}
        heldByMe={thread.held_by_me}
        words={{
          write: t("inbox.write"),
          send: t("inbox.send"),
          sending: t("inbox.sending"),
          take: t("inbox.take"),
          giveBack: t("inbox.give_back"),
          reply: t("inbox.mode.reply"),
          note: t("inbox.mode.note"),
          noteHint: t("inbox.note_hint"),
          noteSend: t("inbox.note_send"),
          cite: t("inbox.note_cite"),
          quickHint: t("inbox.quick_hint"),
          failed: t("error.failed"),
          errors: atendimentoRefusals([
            "window_closed",
            "message_invalid",
            "conversation_not_found",
            "number_disconnected",
            "note_invalid",
          ]),
        }}
      />
    </Card>
  );
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (INBOX_VIEWS as readonly string[]).includes(one(params.ver)) ? (one(params.ver) as InboxView) : "todas";
  const open = UUID.test(one(params.c)) ? one(params.c) : null;
  const header = (
    <PageHeader
      title={t("inbox.title")}
      hint={t("inbox.hint")}
      aside={
        <span className="flex flex-wrap gap-4">
          <Link href="/atendimento/atendente" className="text-primary text-sm font-semibold">
            {t("attendant.link")}
          </Link>
          <Link href="/atendimento/salas" className="text-primary text-sm font-semibold">
            {t("rooms.link")}
          </Link>
        </span>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readInbox(claims, view, 1, open).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("inbox.what")} />
      </>
    );
  }
  const { whatsapp, rows, thread, quick } = read;
  if (!whatsapp?.number || (whatsapp.number.state !== "active" && rows.length === 0)) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<WhatsappLogoIcon size={32} />}
            title={t("inbox.none_title")}
            line={t("inbox.none_line")}
            action={
              <ButtonLink href="/settings/conexoes" variant="outline" size="sm">
                {t("inbox.connect")}
              </ButtonLink>
            }
          />
        </Card>
        <LiveTopics topics={["conversas"]} />
      </>
    );
  }
  return (
    <>
      {header}
      <nav aria-label={t("inbox.views")} className="flex flex-wrap gap-2">
        {INBOX_VIEWS.map((v) => (
          <Link
            key={v}
            href={hrefOf(v, open)}
            aria-current={v === view ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
              v === view
                ? "border-primary bg-primary-tint text-text-primary"
                : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
            )}
          >
            {t(`inbox.view.${v}`)}
          </Link>
        ))}
      </nav>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <Card className={cn("p-0", thread ? "hidden lg:flex" : "")}>
          {rows.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<ChatsCircleIcon size={28} />}
                title={t("inbox.empty_title")}
                line={t("inbox.empty_line")}
              />
            </div>
          ) : (
            <ul className="divide-grey-100 flex flex-col divide-y">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link
                    href={hrefOf(view, row.id)}
                    aria-current={row.id === open ? "page" : undefined}
                    className={cn(
                      "flex flex-col gap-1 px-4 py-3 no-underline",
                      row.id === open ? "bg-primary-tint" : "hover:bg-grey-25",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-text-primary truncate font-semibold">{row.name ?? phone(row.wa_id)}</span>
                      <span className="text-text-muted shrink-0 text-xs">
                        {row.last_message_at ? hour(row.last_message_at) : ""}
                      </span>
                    </span>
                    <span className="text-text-secondary-dark truncate text-sm">{row.last_preview ?? ""}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-text-muted text-xs">{holderWords(row.holder, row.held_by)}</span>
                      {row.unread > 0 ? <Chip tone="primary">{t("inbox.unread", { count: row.unread })}</Chip> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {thread ? (
          <Conversation view={view} thread={thread} quick={quick} />
        ) : (
          <Card className="hidden min-h-[28rem] items-center justify-center lg:flex">
            <p className="text-text-muted text-sm">{t("inbox.pick")}</p>
          </Card>
        )}
      </div>
      <LiveTopics topics={["conversas"]} />
    </>
  );
}
