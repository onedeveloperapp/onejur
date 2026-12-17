// The attendance (docs/PLANO.md F4; parity AT-013, AT-020): the conversations of the firm's WhatsApp, the newest first,
// by view (all, with the team, with OneJur), each with who it is, its last message, what is new and who holds it; and
// the conversation chosen, its messages with who wrote each (the client, a person of the firm, OneJur, the firm's
// phone) and where each stands, the window to write freely and, with a person, the field to write. With no number
// connected, it says where to connect it. The page follows the database (the mark conversas).
import { ChatsCircleIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Suspense } from "react";
import {
  INBOX_FILTERS,
  INBOX_VIEWS,
  atendimentoHas as has,
  atendimentoHour as hour,
  atendimentoPhone as phone,
  atendimentoRefusals,
  atendimentoDay as day,
  atendimentoWhen as when,
  atendimentoWords as t,
  meetingLine,
  readInbox,
  type ConversationRow,
  type InboxAsk,
  type InboxView,
  type QuickReplies,
  type Thread,
  type ThreadEvent,
  type ThreadMessage,
} from "../../../../domains/atendimento/index.ts";
import { casesWords } from "../../../../domains/casos/index.ts";
import { clientOverdueWords, reminderHiddenWords } from "../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { cookies } from "next/headers";
import { buttonClass } from "../../../../ui/button.tsx";
import { searchConversationsAction } from "./actions.ts";
import { Composer } from "./composer.tsx";
import { ScheduledList } from "./scheduled.tsx";
import { ConversationTasks } from "../tarefas/conversation-tasks.tsx";
import { ConversationFunnel } from "../marketing/funil/conversation-funnel.tsx";
import { INBOX_SEARCH_COOKIE, INBOX_SEARCH_MARK, INBOX_SEARCH_MAX } from "./search.ts";

/** The clock of the request, read once outside the render (how long a client waits). */
const nowMs = () => Date.now();

export const metadata = { title: t("inbox.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function hrefOf(view: InboxView, conversation: string | null, ask?: InboxAsk) {
  const next = new URLSearchParams();
  if (view !== "todas") next.set("ver", view);
  if (ask?.filter) next.set("filtro", ask.filter);
  if (ask?.order === "espera") next.set("ordem", "espera");
  if (ask?.query) next.set("busca", INBOX_SEARCH_MARK);
  if (conversation) next.set("c", conversation);
  const text = next.toString();
  return text ? `/atendimento?${text}` : "/atendimento";
}

/** How long the client waits, in words: "Esperando há 3 h". */
function waitWords(since: string, now: number): string {
  const minutes = Math.max(1, Math.round((now - Date.parse(since)) / 60_000));
  if (minutes < 60) return t("inbox.waits_minutes", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t("inbox.waits_hours", { count: hours });
  return t("inbox.waits_days", { count: Math.round(hours / 24) });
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
  // A reminder of payment, to who does not read the books (FI-039): never its value.
  if (message.reminder) return reminderHiddenWords();
  return t("inbox.kind.other", { kind: message.kind });
}

/** In how long a client was answered, in the units a person reads (AT-049). */
function answeredIn(seconds: number): string {
  if (seconds < 60) return t("inbox.in_seconds", { count: Math.max(1, seconds) });
  if (seconds < 3600) return t("inbox.in_minutes", { count: Math.round(seconds / 60) });
  if (seconds < 86_400) return t("inbox.in_hours", { count: Math.round(seconds / 3600) });
  return t("inbox.in_days", { count: Math.round(seconds / 86_400) });
}

function Message({ message }: { message: ThreadMessage }) {
  const mine = message.direction === "out";
  const state = `inbox.state.${message.state}`;
  return (
    <li className={cn("flex flex-col gap-0.5", mine ? "items-end" : "items-start")}>
      <span
        className={cn(
          "max-w-[85%] rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line",
          mine ? "bg-primary-tint text-text-primary" : "bg-grey-50 text-text-primary",
        )}
      >
        {body(message)}
      </span>
      <span className="text-text-muted text-xs">
        {authorWords(message)} · {hour(message.at)}
        {mine && has(state) ? ` · ${t(state)}` : ""}
      </span>
      {message.answered ? (
        <span className="text-text-muted text-xs">
          {message.answered.by === "onejur"
            ? t("inbox.answered_onejur", { time: answeredIn(message.answered.seconds) })
            : t("inbox.answered_person", { time: answeredIn(message.answered.seconds) })}
        </span>
      ) : null}
    </li>
  );
}

type Item =
  | { kind: "message"; at: string; message: ThreadMessage }
  | { kind: "note"; at: string; note: Thread["notes"][number] }
  | { kind: "event"; at: string; event: ThreadEvent };

/** What OneJur or the team did in the conversation, in a line of the thread (AT-049); null for a kind it does not say. */
function eventWords(event: ThreadEvent): string | null {
  const who = event.by ?? t("inbox.holder.person_unknown");
  const number = event.detail.number ?? 0;
  switch (event.kind) {
    case "conversation.case_opened":
      return t("event.case_opened", { number });
    case "conversation.called":
      return event.detail.reason ? t("event.called", { reason: event.detail.reason }) : t("event.called_plain");
    case "conversation.taken":
      return t("event.taken", { name: who });
    case "conversation.given_back":
      return t("event.given_back", { name: who });
    case "conversation.link_sent":
      return t("event.link_sent", { number });
    case "conversation.signature_sent":
      return t("event.signature_sent", { number });
    case "conversation.document_joined":
      return t("event.document_joined", { number });
    case "conversation.referred":
      return t("event.referred");
    case "conversation.passed":
      return t("event.passed", { name: who, to: event.detail.to ?? "" });
    default:
      return null;
  }
}

function Conversation({ view, thread, quick }: { view: InboxView; thread: Thread; quick: QuickReplies | null }) {
  const items: Item[] = [
    ...thread.messages.map((message): Item => ({ kind: "message", at: message.received_at, message })),
    ...thread.notes.map((note): Item => ({ kind: "note", at: note.at, note })),
    ...thread.events.map((event): Item => ({ kind: "event", at: event.at, event })),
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
      <details className="border-grey-100 rounded-lg border px-3 py-2 text-sm">
        <summary className="text-text-primary cursor-pointer font-semibold">{t("contact.title")}</summary>
        {thread.ad ? (
          <p className="text-text-secondary-dark m-0 mt-2">
            {thread.ad.headline
              ? t("contact.ad_named", { headline: thread.ad.headline, day: day(thread.ad.at) })
              : t("contact.ad", { day: day(thread.ad.at) })}
          </p>
        ) : null}
        {thread.referral ? (
          <p className="text-text-secondary-dark m-0 mt-2">
            {t("contact.referral", { name: thread.referral.name, day: day(thread.referral.at) })}
          </p>
        ) : null}
        {thread.contact ? (
          <div className="mt-2 flex flex-col gap-2">
            <span className="text-text-secondary-dark">
              {[
                thread.contact.name,
                thread.contact.city
                  ? `${thread.contact.city}${thread.contact.uf ? `/${thread.contact.uf}` : ""}`
                  : null,
                t("contact.channel"),
                t("contact.since", { day: day(thread.contact.since) }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {thread.contact.overdue ? (
              <span className="flex flex-wrap items-center gap-2">
                <Chip tone="warning">{clientOverdueWords(null).chip}</Chip>
                {thread.contact.books ? (
                  <Link href="/financeiro/contas" className="text-primary font-semibold">
                    {clientOverdueWords(null).toBooks}
                  </Link>
                ) : null}
              </span>
            ) : null}
            {thread.contact.cases.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {thread.contact.cases.map((kase) => (
                  <li key={kase.id} className="flex flex-wrap gap-x-2">
                    <Link href={`/casos/${kase.id}`} className="text-primary font-semibold">
                      {t("inbox.case", { number: kase.number })}
                    </Link>
                    <span className="text-text-secondary-dark">
                      {[kase.area, casesWords(`stage.${kase.stage}` as never), kase.lawyer ?? t("contact.no_lawyer")]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-text-muted">{t("contact.no_cases")}</span>
            )}
          </div>
        ) : (
          <p className="text-text-muted m-0 mt-2">{t("contact.unknown")}</p>
        )}
      </details>
      {/* The conversation's tasks and "Criar tarefa" (TR-039, TR-A03): their own read, which never holds the thread. */}
      <Suspense fallback={null}>
        <ConversationTasks conversationId={thread.id} name={name} />
      </Suspense>
      {/* Where the person's card stands on the Funil, one line per area (MK-011): its own read too. */}
      <Suspense fallback={null}>
        <ConversationFunnel conversationId={thread.id} />
      </Suspense>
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
          ) : item.kind === "event" ? (
            eventWords(item.event) ? (
              <li key={`e${item.event.id}`} className="text-text-muted text-center text-xs">
                {eventWords(item.event)} · {hour(item.event.at)}
              </li>
            ) : null
          ) : (
            <li key={item.note.id} className="flex flex-col items-center gap-0.5">
              <span className="bg-warning-tint text-text-primary max-w-[85%] rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line">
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
      <ScheduledList
        items={thread.scheduled.map((item) => ({
          id: item.id,
          body: item.body,
          failed: item.status === "failed",
          mine: item.mine,
          line:
            item.status === "failed"
              ? t("later.failed", { when: when(item.at), why: t(`later.why.${item.code ?? "window_closed"}`) })
              : t("later.waits", { when: when(item.at), name: item.by ?? t("inbox.holder.person_unknown") }),
        }))}
        words={{
          title: t("later.title"),
          cancel: t("later.cancel"),
          dismiss: t("later.dismiss"),
          failed: t("error.failed"),
        }}
      />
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
          suggest: t("suggest.ask"),
          suggesting: t("suggest.asking"),
          suggestOffer: t("suggest.offer"),
          suggestUse: t("suggest.use"),
          suggestDrop: t("suggest.drop"),
          suggestFlagged: t("suggest.flagged"),
          suggestSlow: t("suggest.slow"),
          later: t("later.ask"),
          laterToday: t("later.today"),
          laterTomorrow: t("later.tomorrow"),
          laterOther: t("later.other"),
          laterKeep: t("later.keep"),
          laterHint: t("later.hint"),
          laterKept: t("later.kept"),
          pass: t("pass.open"),
          passTo: t("pass.to"),
          passChoose: t("pass.choose"),
          passNote: t("pass.note"),
          passSend: t("pass.send"),
          passed: t("pass.done", { name: "{name}" }),
          failed: t("error.failed"),
          errors: atendimentoRefusals([
            "pass_person",
            "window_closed",
            "message_invalid",
            "conversation_not_found",
            "number_disconnected",
            "note_invalid",
            "suggest_limit",
            "schedule_when",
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
  const filter = (INBOX_FILTERS as readonly string[]).includes(one(params.filtro))
    ? (one(params.filtro) as InboxAsk["filter"])
    : null;
  const query =
    one(params.busca) === INBOX_SEARCH_MARK
      ? ((await cookies()).get(INBOX_SEARCH_COOKIE)?.value ?? "").trim().slice(0, INBOX_SEARCH_MAX) || null
      : null;
  const holderParam = one(params.com);
  const ask: InboxAsk = {
    filter,
    query,
    order: one(params.ordem) === "espera" ? "espera" : "recentes",
    area: UUID.test(one(params.area)) ? one(params.area) : null,
    holder: ["onejur", "me", "phone"].includes(holderParam) || UUID.test(holderParam) ? holderParam : null,
  };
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
  const read = await readInbox(claims, view, 1, open, ask).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("inbox.what")} />
      </>
    );
  }
  const { whatsapp, rows, thread, quick, counts } = read;
  const now = nowMs();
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
            href={hrefOf(v, open, ask)}
            aria-current={v === view ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
              v === view
                ? "border-primary bg-primary-tint text-text-primary"
                : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
            )}
          >
            {t(`inbox.view.${v}`)}
            {counts ? <span className="text-text-muted ml-1.5 font-normal">{counts[v]}</span> : null}
          </Link>
        ))}
      </nav>
      <form action={searchConversationsAction} className="flex flex-wrap items-end gap-3">
        {view === "todas" ? null : <input type="hidden" name="ver" value={view} />}
        <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-semibold">
          {t("inbox.search")}
          <input
            type="search"
            name="busca"
            defaultValue={query ?? ""}
            maxLength={INBOX_SEARCH_MAX}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("inbox.filter")}
          <select
            name="filtro"
            defaultValue={filter ?? ""}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          >
            <option value="">{t("inbox.filter_none")}</option>
            {INBOX_FILTERS.map((f) => (
              <option key={f} value={f}>
                {t(`inbox.filter.${f}`)}
              </option>
            ))}
          </select>
        </label>
        {counts && counts.areas.length > 0 ? (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {t("inbox.area")}
            <select
              name="area"
              defaultValue={ask.area ?? ""}
              className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
            >
              <option value="">{t("inbox.area_all")}</option>
              {counts.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("inbox.holder_filter")}
          <select
            name="com"
            defaultValue={ask.holder ?? ""}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          >
            <option value="">{t("inbox.holder_all")}</option>
            <option value="onejur">{t("inbox.holder.onejur")}</option>
            <option value="me">{t("inbox.holder_me")}</option>
            <option value="phone">{t("inbox.holder.phone")}</option>
            {(quick?.people ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {t("inbox.holder.person", { name: person.name })}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("inbox.order")}
          <select
            name="ordem"
            defaultValue={ask.order}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          >
            <option value="recentes">{t("inbox.order.recentes")}</option>
            <option value="espera">{t("inbox.order.espera")}</option>
          </select>
        </label>
        <button type="submit" className={buttonClass("outline")}>
          {t("inbox.apply")}
        </button>
      </form>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <Card className={cn("p-0", thread ? "hidden lg:flex" : "")}>
          {rows.length === 0 ? (
            <div className="p-5">
              {filter || query || ask.area || ask.holder ? (
                <EmptyState
                  icon={<ChatsCircleIcon size={28} />}
                  title={t("inbox.empty_search")}
                  action={
                    <ButtonLink href={hrefOf(view, null)} variant="text" size="sm">
                      {t("inbox.clear")}
                    </ButtonLink>
                  }
                />
              ) : (
                <EmptyState
                  icon={<ChatsCircleIcon size={28} />}
                  title={t("inbox.empty_title")}
                  line={t("inbox.empty_line")}
                />
              )}
            </div>
          ) : (
            <ul className="divide-grey-100 flex flex-col divide-y">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link
                    href={hrefOf(view, row.id, ask)}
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
                      {row.waits_since ? (
                        <span className="text-text-secondary-dark text-xs font-semibold">
                          {waitWords(row.waits_since, now)}
                        </span>
                      ) : null}
                      {row.area ? <Chip>{row.area}</Chip> : null}
                      {row.from_ad ? <Chip>{t("inbox.from_ad")}</Chip> : null}
                      {row.unread > 0 ? (
                        <Chip tone="primary">
                          {row.unread === 1 ? t("inbox.unread_one") : t("inbox.unread", { count: row.unread })}
                        </Chip>
                      ) : null}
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
      <LiveTopics topics={["conversas", "reunioes", "tarefas"]} />
    </>
  );
}
