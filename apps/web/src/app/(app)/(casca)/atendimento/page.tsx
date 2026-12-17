// The attendance (docs/PLANO.md F4; parity AT-013, AT-020): the conversations of the firm's WhatsApp, the newest first,
// by view (all, waiting for the reader, with OneJur), each with who it is, who wrote its last message, what is new and
// where it stands by the rule "Esperando você" counts with; and the conversation chosen, its messages by day with who
// wrote each (the client, a person of the firm, OneJur, OneJur approved by a person, the firm's phone), the files the
// client sent, where each message stands and why one did not go, what holds the field to write, and the contact's card
// beside it. The list's bar narrows every count as it narrows the list, its filters said as chips; the list says when
// it shows less than its view has. With no number connected, it says what OneJur does once it is. The page follows the
// database (the mark conversas).
import {
  ArrowLeftIcon,
  CalendarCheckIcon,
  ChatsCircleIcon,
  IdentificationCardIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import {
  INBOX_FILTERS,
  INBOX_PAGES_MAX,
  INBOX_VIEWS,
  THREAD_MESSAGES_MAX,
  atendimentoDay as day,
  atendimentoHas as has,
  atendimentoHour as hour,
  atendimentoPhone as phone,
  atendimentoRefusals,
  atendimentoWhen as when,
  atendimentoWords as t,
  inboxByDay,
  inboxFailedWords,
  inboxHolderWords,
  inboxKindWords,
  inboxOwesWords,
  inboxPreviewWords,
  inboxReplyHold,
  inboxRowState,
  inboxRowTime,
  meetingLine,
  readInbox,
  type InboxAsk,
  type InboxCounts,
  type InboxRowState,
  type InboxView,
  type QuickReplies,
  type Thread,
  type ThreadEvent,
  type ThreadMessage,
  type WhatsAppView,
} from "../../../../domains/atendimento/index.ts";
import { casesWords } from "../../../../domains/casos/index.ts";
import { clientOverdueWords, reminderHiddenWords } from "../../../../domains/financeiro/index.ts";
import { marketingWords } from "../../../../domains/marketing/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { Button, ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { ConversationFunnel } from "../marketing/funil/conversation-funnel.tsx";
import { undoRemarketingAction } from "../marketing/remarketing/actions.ts";
import { ConversationTasks } from "../tarefas/conversation-tasks.tsx";
import { decideMeetingAction, searchConversationsAction } from "./actions.ts";
import { Composer } from "./composer.tsx";
import { FilterSelect } from "./filter-select.tsx";
import { HeadActs, TakeButton, type HeadActsWords } from "./head-acts.tsx";
import { ScheduledList } from "./scheduled.tsx";
import { INBOX_SEARCH_COOKIE, INBOX_SEARCH_MARK, INBOX_SEARCH_MAX } from "./search.ts";
import { ThreadScroll } from "./thread-scroll.tsx";

/** The clock of the request, read once outside the render (how long a client waits, the day of each line). */
const nowMs = () => Date.now();

export const metadata = { title: t("inbox.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const PAGE = 50;
const OUTCOMES = ["seguir", "remarcar", "faltou"] as const;

/** Where the list stands besides its view: what the person asked of it, how many pages it draws, how many messages. */
interface Place {
  ask: InboxAsk;
  pages: number;
  messages: number;
}

/**
 * The address of the attendance with everything the person asked of the list (the view, the filter, the area, who
 * holds it, the order, the search, how many pages): opening a conversation or changing the view never undoes a filter.
 * Only "Ver todas as conversas" and a chip's "x" take one away, by passing the place without it.
 */
function hrefOf(view: InboxView, conversation: string | null, place?: Partial<Place>): string {
  const ask = place?.ask;
  const next = new URLSearchParams();
  if (view !== "todas") next.set("ver", view);
  if (ask?.filter) next.set("filtro", ask.filter);
  if (ask?.area) next.set("area", ask.area);
  if (ask?.holder) next.set("com", ask.holder);
  if (ask?.order === "espera") next.set("ordem", "espera");
  if (ask?.query) next.set("busca", INBOX_SEARCH_MARK);
  if (place?.pages && place.pages > 1) next.set("mais", String(place.pages));
  if (conversation) next.set("c", conversation);
  if (conversation && place?.messages && place.messages > PAGE) next.set("msgs", String(place.messages));
  const text = next.toString();
  return text ? `/atendimento?${text}` : "/atendimento";
}

const STATE_TONE: Record<InboxRowState["tone"], Tone> = {
  attention: "warning",
  working: "primary",
  failure: "error",
  info: "neutral",
};

function authorWords(message: ThreadMessage): string {
  if (message.author === "onejur" && message.approved_by)
    return t("inbox.author.approved", { name: message.approved_by });
  if (message.author === "person") return message.by ?? t("inbox.holder.person_unknown");
  const key = `inbox.author.${message.author}`;
  return has(key) ? t(key) : t("inbox.author.client");
}

/** In how long a client was answered, in the units a person reads (AT-049). */
function answeredIn(seconds: number): string {
  if (seconds < 60) return t("inbox.in_seconds", { count: Math.max(1, seconds) });
  if (seconds < 3600) return t("inbox.in_minutes", { count: Math.round(seconds / 60) });
  if (seconds < 86_400) return t("inbox.in_hours", { count: Math.round(seconds / 3600) });
  return t("inbox.in_days", { count: Math.round(seconds / 86_400) });
}

/** A file the client sent (AT-012): what it is in words, and "Abrir" once OneJur kept it among the firm's files. */
function Media({ message }: { message: ThreadMessage }) {
  const media = message.media;
  if (!media) return null;
  return (
    <span className="flex flex-col gap-1">
      <span className="font-semibold">
        {media.name
          ? t("inbox.media.named", { kind: inboxKindWords(message), name: media.name })
          : inboxKindWords(message)}
      </span>
      {media.state === "stored" && media.file_id ? (
        <a
          href={`/api/arquivos/${media.file_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary font-semibold"
        >
          {t("inbox.media.open")}
        </a>
      ) : media.state === "fetching" || media.state === "gone" || media.state === "refused" ? (
        <span className="text-text-secondary-dark text-xs">{t(`inbox.media.${media.state}`)}</span>
      ) : null}
      {media.transcript ? (
        <span className="text-text-secondary-dark">{t("inbox.media.said", { text: media.transcript })}</span>
      ) : media.hearing ? (
        <span className="text-text-secondary-dark text-xs">{t("inbox.media.hearing")}</span>
      ) : null}
    </span>
  );
}

function Message({ message }: { message: ThreadMessage }) {
  const mine = message.direction === "out";
  const state = `inbox.state.${message.state}`;
  // A reminder of payment, to who does not read the books (FI-039): never its value.
  const text = message.body ?? (message.reminder ? reminderHiddenWords() : null);
  const meta = [
    authorWords(message),
    hour(message.at),
    mine && message.state !== "failed" && has(state) ? t(state) : null,
  ].filter(Boolean);
  return (
    <li className={cn("flex flex-col gap-0.5", mine ? "items-end" : "items-start")}>
      {message.followup ? (
        <span className="text-text-muted text-xs">
          {t("inbox.followup", { step: message.followup.step, total: message.followup.total })}
        </span>
      ) : null}
      <span
        className={cn(
          "flex max-w-[85%] flex-col gap-1.5 rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line",
          mine ? "bg-primary-tint text-text-primary" : "bg-grey-50 text-text-primary",
        )}
      >
        <Media message={message} />
        {text ? <span>{text}</span> : message.media ? null : <span>{inboxKindWords(message)}</span>}
      </span>
      <span className="text-text-muted text-xs">{meta.join(" · ")}</span>
      {mine && message.state === "failed" ? (
        <span className="text-text-primary flex items-center gap-1 text-xs font-semibold">
          <WarningCircleIcon size={14} aria-hidden className="text-error shrink-0" />
          {t("inbox.failed_why", { why: inboxFailedWords(message.error_code) })}
        </span>
      ) : null}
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
  | { kind: "event"; at: string; event: ThreadEvent }
  | { kind: "ad"; at: string; ad: NonNullable<Thread["ad"]> };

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
    // What the Remarketing did to the person's card of the Funil (atendimento-19).
    case "funnel.lost":
      return event.detail.reason
        ? t("event.followup_lost", { reason: event.detail.reason })
        : t("event.followup_lost_plain");
    case "funnel.reopened":
      return event.detail.stage
        ? t("event.followup_back", { stage: event.detail.stage })
        : t("event.followup_back_plain");
    case "remarketing.undone":
      return event.detail.stage
        ? t("event.followup_undone", { name: who, stage: event.detail.stage })
        : t("event.followup_undone_plain", { name: who });
    default:
      return null;
  }
}

function adWords(ad: NonNullable<Thread["ad"]>): string {
  return ad.headline
    ? t("contact.ad_named", { headline: ad.headline, day: day(ad.at) })
    : t("contact.ad", { day: day(ad.at) });
}

function ItemLine({ item }: { item: Item }) {
  if (item.kind === "message") return <Message message={item.message} />;
  if (item.kind === "note") {
    return (
      <li className="flex flex-col items-center gap-0.5">
        <span className="bg-warning-tint text-text-primary max-w-[85%] rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line">
          {item.note.body}
        </span>
        <span className="text-text-muted text-xs">
          {t("inbox.note_by", { name: item.note.by ?? t("inbox.holder.person_unknown") })} · {hour(item.note.at)}
        </span>
      </li>
    );
  }
  const words = item.kind === "ad" ? adWords(item.ad) : eventWords(item.event);
  if (!words) return null;
  const lost =
    item.kind === "event" && item.event.detail.undo && item.event.detail.card ? item.event.detail.card : null;
  return (
    <li className="text-text-muted flex flex-col items-center gap-1 text-center text-xs">
      <span>
        {words} · {hour(item.at)}
      </span>
      {lost ? <UndoLoss card={lost} /> : null}
    </li>
  );
}

/** "Desfazer" beside the loss the Remarketing recorded for a silence, while it may still be undone (atendimento-19). */
function UndoLoss({ card }: { card: string }) {
  return (
    <ConfirmButton
      variant="text"
      size="sm"
      act={{
        key: `undo-${card}`,
        label: t("event.undo_loss"),
        title: t("event.undo_loss_title"),
        line: t("event.undo_loss_line"),
        confirm: t("event.undo_loss_confirm"),
        run: undoRemarketingAction.bind(null, card),
      }}
      words={{
        back: t("notices.back"),
        confirm: t("notices.confirm"),
        save: t("notices.confirm"),
        working: t("notices.working"),
        failed: t("error.failed"),
        errors: {
          card_open_again: marketingWords("error.card_open_again"),
          loss_not_undoable: marketingWords("error.loss_not_undoable"),
          card_not_found: marketingWords("error.card_not_found"),
          not_in_visit: marketingWords("error.not_in_visit"),
        },
      }}
    />
  );
}

/** The meeting of the conversation (AT-032): where it stands, and, once held with nobody's decision, how the case goes on. */
function MeetingLine({ thread }: { thread: Thread }) {
  const meeting = thread.meeting;
  if (!meeting) return null;
  const toCase =
    meeting.case_id && meeting.case_number !== null ? (
      <Link href={`/casos/${meeting.case_id}#reuniao`} className="text-primary text-sm font-semibold">
        {t("meeting.go_case", { number: meeting.case_number })}
      </Link>
    ) : null;
  if (meeting.status === "scheduled" && meeting.held) {
    return (
      <div className="bg-warning-tint flex flex-col gap-2 rounded-md px-3 py-2">
        <span className="text-text-primary flex items-center gap-2 text-sm font-semibold">
          <CalendarCheckIcon size={18} aria-hidden className="text-warning shrink-0" />
          {t("meeting.held")}
        </span>
        {thread.decides ? (
          <span className="flex flex-wrap gap-2">
            {OUTCOMES.map((outcome) => (
              <ConfirmButton
                key={outcome}
                variant={outcome === "seguir" ? "primary" : "outline"}
                act={{
                  key: `${meeting.id}-${outcome}`,
                  label: t(`meeting.decide.${outcome}`),
                  title: t(`meeting.decide.${outcome}`),
                  line: t(`meeting.decide.${outcome}_line`),
                  run: decideMeetingAction.bind(null, meeting.id, outcome),
                }}
                words={{
                  back: t("notices.back"),
                  confirm: t("notices.confirm"),
                  save: t("notices.confirm"),
                  working: t("notices.working"),
                  failed: t("error.failed"),
                  errors: atendimentoRefusals(["meeting_not_found", "meeting_not_held", "outcome_invalid"]),
                }}
              />
            ))}
          </span>
        ) : (
          <span className="text-text-secondary-dark text-sm">{t("meeting.held_waits")}</span>
        )}
        {toCase}
      </div>
    );
  }
  return (
    <div className="bg-primary-tint flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2">
      <span className="text-text-primary text-sm">{meetingLine(meeting)}</span>
      {toCase}
    </div>
  );
}

/** The contact's card (AT-051): who the person is, where they live, since when, their cases; the tasks and the Funil. */
function ContactCard({ thread, name }: { thread: Thread; name: string }) {
  const contact = thread.contact;
  return (
    <Card className="min-w-0 lg:col-start-2 xl:col-start-3 xl:row-start-1 xl:self-start">
      <CardTitle icon={<IdentificationCardIcon size={22} aria-hidden />}>{t("contact.title")}</CardTitle>
      {contact ? (
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
          <dt className="text-text-muted">{t("contact.name")}</dt>
          <dd className="text-text-primary m-0">{contact.name}</dd>
          {contact.city ? (
            <>
              <dt className="text-text-muted">{t("contact.city")}</dt>
              <dd className="text-text-primary m-0">{contact.uf ? `${contact.city}/${contact.uf}` : contact.city}</dd>
            </>
          ) : null}
          <dt className="text-text-muted">{t("contact.channel_label")}</dt>
          <dd className="text-text-primary m-0">
            {t("contact.channel")} {phone(thread.wa_id)}
          </dd>
          <dt className="text-text-muted">{t("contact.since_label")}</dt>
          <dd className="text-text-primary m-0">{day(contact.since)}</dd>
        </dl>
      ) : (
        <p className="text-text-muted m-0 text-sm">{t("contact.unknown")}</p>
      )}
      {thread.ad ? <p className="text-text-secondary-dark m-0 text-sm">{adWords(thread.ad)}</p> : null}
      {thread.referral ? (
        <p className="text-text-secondary-dark m-0 text-sm">
          {t("contact.referral", { name: thread.referral.name, day: day(thread.referral.at) })}
        </p>
      ) : null}
      {contact?.overdue ? (
        <span className="flex flex-wrap items-center gap-2">
          <Chip tone="warning">{clientOverdueWords(null).chip}</Chip>
          {contact.books ? (
            <Link href="/financeiro/contas" className="text-primary text-sm font-semibold">
              {clientOverdueWords(null).toBooks}
            </Link>
          ) : null}
        </span>
      ) : null}
      {contact ? (
        contact.cases.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {contact.cases.map((kase) => (
              <li
                key={kase.id}
                className="border-grey-100 flex flex-col gap-1 border-t pt-2 first:border-t-0 first:pt-0"
              >
                <Link href={`/casos/${kase.id}`} className="text-primary text-sm font-semibold">
                  {t("inbox.case", { number: kase.number })}
                </Link>
                <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
                  {kase.area ? (
                    <>
                      <dt className="text-text-muted">{t("contact.area")}</dt>
                      <dd className="text-text-primary m-0">{kase.area}</dd>
                    </>
                  ) : null}
                  <dt className="text-text-muted">{t("contact.stage")}</dt>
                  <dd className="text-text-primary m-0">{casesWords(`stage.${kase.stage}` as never)}</dd>
                  <dt className="text-text-muted">{t("contact.lawyer")}</dt>
                  <dd className="text-text-primary m-0">{kase.lawyer ?? t("contact.no_lawyer")}</dd>
                </dl>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-text-muted text-sm">{t("contact.no_cases")}</span>
        )
      ) : null}
      {/* The conversation's tasks and "Criar tarefa" (TR-039, TR-A03): their own read, which never holds the thread. */}
      <Suspense fallback={null}>
        <ConversationTasks conversationId={thread.id} name={name} />
      </Suspense>
      {/* Where the person's card stands on the Funil, one line per area (MK-011): its own read too. */}
      <Suspense fallback={null}>
        <ConversationFunnel conversationId={thread.id} />
      </Suspense>
    </Card>
  );
}

function Conversation({
  view,
  place,
  thread,
  quick,
  now,
}: {
  view: InboxView;
  place: Place;
  thread: Thread;
  quick: QuickReplies | null;
  now: Date;
}) {
  const items: Item[] = [
    ...thread.messages.map((message): Item => ({ kind: "message", at: message.received_at, message })),
    ...thread.notes.map((note): Item => ({ kind: "note", at: note.at, note })),
    ...thread.events.map((event): Item => ({ kind: "event", at: event.at, event })),
    ...(thread.ad && !thread.older ? [{ kind: "ad", at: thread.ad.at, ad: thread.ad } as Item] : []),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const name = thread.name ?? phone(thread.wa_id);
  const hold = inboxReplyHold(thread);
  const owes = thread.owes ?? null;
  const takeBeside = thread.waits_team !== null && thread.holder === "onejur";
  const headWords: HeadActsWords = {
    take: t("inbox.take"),
    giveBack: t("inbox.give_back"),
    pass: t("pass.open"),
    passTo: t("pass.to"),
    passChoose: t("pass.choose"),
    passNote: t("pass.note"),
    passSend: t("pass.send"),
    passed: t("pass.done", { name: "{name}" }),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["pass_person", "conversation_not_found"]),
  };
  return (
    <>
      <Card className="min-w-0 lg:col-start-2">
        <div className="flex flex-col gap-2">
          <Link
            href={hrefOf(view, null, place)}
            className="text-text-secondary-dark inline-flex items-center gap-1 text-sm font-semibold no-underline lg:hidden"
          >
            <ArrowLeftIcon size={16} aria-hidden />
            {t("inbox.back")}
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="flex min-w-0 flex-col">
              <h2 className="text-text-primary-dark text-lg font-bold [overflow-wrap:anywhere]">{name}</h2>
              <span className="text-text-muted text-xs">{phone(thread.wa_id)}</span>
            </span>
            <span className="flex flex-wrap gap-2">
              {owes ? (
                <Chip tone="warning">{inboxOwesWords(owes)}</Chip>
              ) : (
                <Chip tone={thread.holder === "onejur" ? "primary" : "neutral"}>
                  {inboxHolderWords(thread.holder, thread.held_by)}
                </Chip>
              )}
              {thread.stopped ? <Chip tone="warning">{t("inbox.stopped")}</Chip> : null}
            </span>
          </div>
          <HeadActs
            key={thread.id}
            conversation={thread.id}
            holder={thread.holder}
            heldByMe={thread.held_by_me}
            takeBeside={takeBeside}
            people={quick?.people ?? []}
            words={headWords}
          />
        </div>
        {thread.waits_team ? (
          <div className="bg-warning-tint flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2">
            <span className="text-text-primary min-w-0 text-sm">
              {t("inbox.waits_team", { reason: thread.waits_team.reason })}
            </span>
            {takeBeside ? <TakeButton conversation={thread.id} words={headWords} variant="primary" /> : null}
          </div>
        ) : null}
        <MeetingLine thread={thread} />
        <ThreadScroll key={`scroll-${thread.id}`} count={items.length} label={t("inbox.thread_label", { name })}>
          {thread.older ? (
            <p className="m-0 flex flex-col items-center gap-1 pb-2 text-center text-xs">
              {place.messages < THREAD_MESSAGES_MAX ? (
                <Link
                  href={hrefOf(view, thread.id, { ...place, messages: place.messages + PAGE })}
                  scroll={false}
                  className="text-primary text-sm font-semibold"
                >
                  {t("inbox.older")}
                </Link>
              ) : (
                <span className="text-text-muted">{t("inbox.older_max", { count: place.messages })}</span>
              )}
            </p>
          ) : null}
          <ol className="m-0 flex list-none flex-col gap-3 p-0 py-2">
            {inboxByDay(items, now).map((group) => (
              <li key={group.key} className="flex flex-col gap-3">
                <h3 className="text-text-muted m-0 text-center text-xs font-semibold">{group.heading}</h3>
                <ol className="m-0 flex list-none flex-col gap-3 p-0">
                  {group.items.map((item) => (
                    <ItemLine
                      key={
                        item.kind === "message"
                          ? item.message.id
                          : item.kind === "note"
                            ? item.note.id
                            : item.kind === "event"
                              ? `e${item.event.id}`
                              : "ad"
                      }
                      item={item}
                    />
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </ThreadScroll>
        {hold === null && thread.window_until ? (
          <p className="text-text-muted m-0 text-xs">{t("inbox.window_until", { when: when(thread.window_until) })}</p>
        ) : null}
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
        {/* Mounted once per conversation: OneJur's new answer never empties what the person types. Its key differs from
            the thread's, its sibling: two children of one parent with the same key made a refresh draw the thread twice,
            the old one left in place. */}
        <Composer
          key={`composer-${thread.id}`}
          draft={thread.draft?.text ?? null}
          draftAt={thread.draft?.at ?? null}
          unread={thread.unread}
          replies={quick?.replies ?? []}
          people={quick?.people ?? []}
          conversation={thread.id}
          canWrite={hold === null}
          hold={hold ? t(`inbox.hold.${hold}`) : null}
          words={{
            write: t("inbox.write"),
            send: t("inbox.send"),
            sending: t("inbox.sending"),
            reply: t("inbox.mode.reply"),
            note: t("inbox.mode.note"),
            noteHint: t("inbox.note_hint"),
            noteSend: t("inbox.note_send"),
            cite: t("inbox.note_cite"),
            quickHint: t("inbox.quick_hint"),
            suggest: t("suggest.ask"),
            suggesting: t("suggest.asking"),
            suggestOffer: t("suggest.offer"),
            draftOffer: t("inbox.draft_offer"),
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
            failed: t("error.failed"),
            errors: atendimentoRefusals([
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
      <ContactCard thread={thread} name={name} />
    </>
  );
}

/**
 * The firm's number, said above the list when it does not send (atendimento-11): switched off, or WhatsApp Web that
 * stopped answering. Who manages the firm account goes to Conexões; the others are told who puts it right.
 */
function NumberLine({ whatsapp }: { whatsapp: WhatsAppView }) {
  const number = whatsapp.number;
  if (!number) return null;
  let words: string | null = null;
  if (number.state !== "active") {
    words = number.disconnected_at
      ? t("inbox.number_off_since", { day: day(number.disconnected_at) })
      : t("inbox.number_off");
  } else if (number.web_state === "offline") {
    words = number.web_offline_since
      ? t("inbox.web_offline_since", { day: day(number.web_offline_since), time: hour(number.web_offline_since) })
      : t("inbox.web_offline");
  }
  if (!words) return null;
  return (
    <Notice tone="warning" icon={<WarningCircleIcon size={20} />}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>{words}</span>
        {whatsapp.manages ? (
          <Link href="/settings/conexoes" className="text-primary font-semibold">
            {t("inbox.connect")}
          </Link>
        ) : (
          <span className="text-text-secondary-dark">{t("inbox.manager_fixes")}</span>
        )}
      </span>
    </Notice>
  );
}

/** Who holds a conversation, as the filter "Com quem" names it. */
function holderLabel(holder: string, quick: QuickReplies | null): string {
  if (holder === "onejur") return t("inbox.holder.onejur");
  if (holder === "me") return t("inbox.holder_me");
  if (holder === "phone") return t("inbox.holder.phone");
  const person = quick?.people.find((p) => p.id === holder);
  return person ? t("inbox.holder.person", { name: person.name }) : t("inbox.holder.person_unknown");
}

/**
 * The list's one bar (atendimento-13): the views with how many each has under the same filters and search; the search;
 * "Filtrar", whose choices apply as they are chosen; "Ordenar"; and the filters in force as chips, each with its "x".
 */
function ListBar({
  view,
  open,
  place,
  counts,
  quick,
}: {
  view: InboxView;
  open: string | null;
  place: Place;
  counts: InboxCounts | null;
  quick: QuickReplies | null;
}) {
  const { ask } = place;
  const fresh = (change: Partial<InboxAsk>): Partial<Place> => ({
    ask: { ...ask, ...change },
    messages: place.messages,
  });
  const chips: { key: string; label: string; href: string }[] = [];
  if (ask.query)
    chips.push({
      key: "busca",
      label: t("inbox.search_chip", { text: ask.query }),
      href: hrefOf(view, open, fresh({ query: null })),
    });
  if (ask.filter)
    chips.push({
      key: "filtro",
      label: t(`inbox.filter.${ask.filter}`),
      href: hrefOf(view, open, fresh({ filter: null })),
    });
  if (ask.area) {
    const area = counts?.areas.find((a) => a.id === ask.area);
    chips.push({
      key: "area",
      label: area ? t("inbox.area_chip", { name: area.name }) : t("inbox.area"),
      href: hrefOf(view, open, fresh({ area: null })),
    });
  }
  if (ask.holder)
    chips.push({
      key: "com",
      label: holderLabel(ask.holder, quick),
      href: hrefOf(view, open, fresh({ holder: null })),
    });
  const narrowed = [ask.filter, ask.area, ask.holder].filter(Boolean).length;
  return (
    <div className={cn("flex flex-col gap-3", open ? "hidden lg:flex" : "")}>
      <nav aria-label={t("inbox.views")} className="flex flex-wrap gap-2">
        {INBOX_VIEWS.map((v) => (
          <Link
            key={v}
            href={hrefOf(v, open, { ask, messages: place.messages })}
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
        {open ? <input type="hidden" name="c" value={open} /> : null}
        <span className="flex min-w-0 flex-[1_1_16rem] items-end gap-2">
          <label htmlFor="atendimento-busca" className="sr-only">
            {t("inbox.search")}
          </label>
          <input
            id="atendimento-busca"
            type="search"
            name="busca"
            defaultValue={ask.query ?? ""}
            maxLength={INBOX_SEARCH_MAX}
            placeholder={t("inbox.search")}
            className="border-grey-200 bg-background-paper text-text-primary h-11 min-w-0 flex-1 rounded-md border px-3 text-base"
          />
          <Button type="submit" variant="outline">
            {t("inbox.search_go")}
          </Button>
        </span>
        <details className="relative">
          <summary
            className={cn(buttonClass("outline"), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}
          >
            {narrowed > 0 ? t("inbox.filters_count", { count: narrowed }) : t("inbox.filters")}
          </summary>
          <div className="border-grey-100 bg-background-paper mt-2 flex w-[min(20rem,calc(100vw-3rem))] flex-col gap-3 rounded-lg border p-4 shadow-md sm:absolute sm:z-20">
            <FilterSelect
              name="filtro"
              label={t("inbox.filter")}
              defaultValue={ask.filter ?? ""}
              options={[
                { value: "", label: t("inbox.filter_none") },
                ...INBOX_FILTERS.map((f) => ({ value: f, label: t(`inbox.filter.${f}`) })),
              ]}
            />
            {counts && counts.areas.length > 0 ? (
              <FilterSelect
                name="area"
                label={t("inbox.area")}
                defaultValue={ask.area ?? ""}
                options={[
                  { value: "", label: t("inbox.area_all") },
                  ...counts.areas.map((a) => ({ value: a.id, label: a.name })),
                ]}
              />
            ) : null}
            <FilterSelect
              name="com"
              label={t("inbox.holder_filter")}
              defaultValue={ask.holder ?? ""}
              options={[
                { value: "", label: t("inbox.holder_all") },
                { value: "onejur", label: t("inbox.holder.onejur") },
                { value: "me", label: t("inbox.holder_me") },
                { value: "phone", label: t("inbox.holder.phone") },
                ...(quick?.people ?? []).map((p) => ({
                  value: p.id,
                  label: t("inbox.holder.person", { name: p.name }),
                })),
              ]}
            />
          </div>
        </details>
        <FilterSelect
          name="ordem"
          label={t("inbox.order")}
          defaultValue={ask.order}
          options={[
            { value: "recentes", label: t("inbox.order.recentes") },
            { value: "espera", label: t("inbox.order.espera") },
          ]}
        />
      </form>
      {chips.length > 0 ? (
        <ul aria-label={t("inbox.filters_in_force")} className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
          {chips.map((chip) => (
            <li key={chip.key}>
              <Link
                href={chip.href}
                aria-label={t("inbox.filter_chip_remove", { label: chip.label })}
                className="border-grey-200 text-text-primary hover:bg-grey-25 inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm no-underline"
              >
                <span className="truncate">{chip.label}</span>
                <XIcon size={14} aria-hidden className="shrink-0" />
              </Link>
            </li>
          ))}
          {chips.length > 1 ? (
            <li>
              <Link href={hrefOf(view, open)} className="text-primary text-sm font-semibold">
                {t("inbox.clear")}
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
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
  const place: Place = {
    ask,
    pages: Math.min(Math.max(Math.trunc(Number(one(params.mais))) || 1, 1), INBOX_PAGES_MAX),
    messages: Math.min(Math.max(Math.trunc(Number(one(params.msgs))) || PAGE, PAGE), THREAD_MESSAGES_MAX),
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
  const read = await readInbox(claims, view, place.pages, open, ask, place.messages).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("inbox.what")} />
      </>
    );
  }
  const { whatsapp, rows, thread, quick, counts } = read;
  const now = new Date(nowMs());
  if (!whatsapp?.number || (whatsapp.number.state !== "active" && rows.length === 0)) {
    // What the firm gives and what OneJur does once it has it (atendimento-23): the way to Conexões only for who can.
    return (
      <>
        {header}
        <Card>
          <EmptyState
            illustration="conversas"
            title={t("inbox.none_title")}
            line={whatsapp?.manages ? t("inbox.none_line_manager") : t("inbox.none_line")}
            action={
              whatsapp?.manages ? (
                <ButtonLink href="/settings/conexoes" variant="outline" size="sm">
                  {t("inbox.connect")}
                </ButtonLink>
              ) : null
            }
          />
        </Card>
        <LiveTopics topics={["conversas"]} />
      </>
    );
  }
  const total = Number(rows[0]?.total ?? 0);
  const narrowed = Boolean(filter || query || ask.area || ask.holder);
  return (
    <>
      {header}
      <NumberLine whatsapp={whatsapp} />
      <ListBar view={view} open={thread ? open : null} place={place} counts={counts} quick={quick} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_18rem]">
        <Card className={cn("min-w-0 p-0 lg:row-span-2 lg:self-start xl:row-span-1", thread ? "hidden lg:flex" : "")}>
          {rows.length === 0 ? (
            <div className="p-5">
              {narrowed ? (
                <EmptyState
                  illustration="conversas"
                  title={t("inbox.empty_search")}
                  action={
                    <ButtonLink href={hrefOf(view, null)} variant="text" size="sm">
                      {t("inbox.clear")}
                    </ButtonLink>
                  }
                />
              ) : (
                <EmptyState
                  illustration="conversas"
                  title={t(`inbox.empty_title_${view}`)}
                  line={t(`inbox.empty_line_${view}`)}
                />
              )}
            </div>
          ) : (
            <>
              <ul className="divide-grey-100 m-0 flex list-none flex-col divide-y p-0">
                {rows.map((row) => {
                  const state = inboxRowState(row, now);
                  return (
                    <li key={row.id} className="min-w-0">
                      <Link
                        href={hrefOf(view, row.id, place)}
                        aria-current={row.id === open ? "page" : undefined}
                        className={cn(
                          "flex min-w-0 flex-col gap-1 px-4 py-3 no-underline",
                          row.id === open ? "bg-primary-tint" : "hover:bg-grey-25",
                        )}
                      >
                        <span className="flex min-w-0 items-center justify-between gap-2">
                          <span className="text-text-primary min-w-0 truncate font-semibold">
                            {row.name ?? phone(row.wa_id)}
                          </span>
                          <span className="text-text-muted shrink-0 text-xs">
                            {row.last_message_at ? inboxRowTime(row.last_message_at, now) : ""}
                          </span>
                        </span>
                        <span className="text-text-secondary-dark min-w-0 truncate text-sm">
                          {inboxPreviewWords(row)}
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          <Chip tone={STATE_TONE[state.tone]}>{state.text}</Chip>
                          {state.wait ? (
                            <span className="text-text-secondary-dark text-xs font-semibold">{state.wait}</span>
                          ) : null}
                          {row.area ? <Chip>{row.area}</Chip> : null}
                          {row.from_ad ? <Chip>{t("inbox.from_ad")}</Chip> : null}
                          {row.stopped ? <Chip tone="warning">{t("inbox.stopped")}</Chip> : null}
                          {row.unread > 0 ? (
                            <Chip tone="primary">
                              {row.unread === 1 ? t("inbox.unread_one") : t("inbox.unread", { count: row.unread })}
                            </Chip>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {total > rows.length ? (
                <div className="border-grey-100 flex flex-col gap-1 border-t px-4 py-3 text-sm">
                  <span className="text-text-muted">{t("inbox.shown", { shown: rows.length, total })}</span>
                  {place.pages < INBOX_PAGES_MAX ? (
                    <Link
                      href={hrefOf(view, open, { ...place, pages: place.pages + 1 })}
                      scroll={false}
                      className="text-primary font-semibold"
                    >
                      {t("inbox.more", { count: Math.min(PAGE, total - rows.length) })}
                    </Link>
                  ) : (
                    <span className="text-text-secondary-dark">{t("inbox.more_search")}</span>
                  )}
                </div>
              ) : null}
            </>
          )}
        </Card>
        {thread ? (
          <Conversation view={view} place={place} thread={thread} quick={quick} now={now} />
        ) : (
          <Card className="hidden min-w-0 lg:col-start-2 lg:flex xl:col-span-2">
            {/* The reading pane takes the drawing while the list beside it has conversations to pick: with none, the
                list's own empty state carries it, one per screen. */}
            <EmptyState
              {...(rows.length > 0 ? { illustration: "conversas" as const } : { icon: <ChatsCircleIcon size={28} /> })}
              title={t("inbox.pick")}
              className="flex-1 justify-center"
              line={
                counts && counts.equipe > 0 && view !== "equipe"
                  ? t("inbox.pick_waits", { count: counts.equipe })
                  : null
              }
              action={
                counts && counts.equipe > 0 && view !== "equipe" ? (
                  <ButtonLink href={hrefOf("equipe", null, place)} variant="outline" size="sm">
                    {t("inbox.view.equipe")}
                  </ButtonLink>
                ) : null
              }
            />
          </Card>
        )}
      </div>
      <LiveTopics topics={["conversas", "reunioes", "tarefas"]} />
    </>
  );
}
