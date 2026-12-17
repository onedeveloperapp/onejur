"use server";

// The acts of the attendance (parity AT-013, AT-020, AT-032): a person writes to a client, takes a conversation from
// OneJur or gives it back, and says how a case goes on after a meeting held, through the attendance's commands, which
// the database checks again.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  addNote,
  askSuggestion,
  decideMeeting,
  endScheduled,
  scheduleMessage,
  holdConversation,
  passConversation,
  INBOX_FILTERS,
  INBOX_VIEWS,
  sendMessage,
} from "../../../../domains/atendimento/index.ts";
import { INBOX_SEARCH_COOKIE, INBOX_SEARCH_MARK, INBOX_SEARCH_MAX, INBOX_SEARCH_SECONDS } from "./search.ts";

export type Outcome = { ok: true } | { ok: false; code: string };

export async function sendMessageAction(conversation: string, body: string): Promise<Outcome> {
  const done = await sendMessage({ conversation, body });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

export async function holdAction(conversation: string, hold: "take" | "give_back" | "read"): Promise<Outcome> {
  const done = await holdConversation({ conversation, hold });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

/** "Passar para" (AT-020): the conversation to a colleague, with a note. */
export async function passAction(conversation: string, to: string, note: string): Promise<Outcome> {
  const done = await passConversation({ conversation, to, note });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

export async function noteAction(conversation: string, body: string, mentions: string[]): Promise<Outcome> {
  const done = await addNote({ conversation, body, mentions });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** The list's search, filter and order (parity AT-048): the search kept in a short cookie, never in the address. */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export async function searchConversationsAction(form: FormData): Promise<void> {
  const store = await cookies();
  const query = field(form, "busca").trim().slice(0, INBOX_SEARCH_MAX);
  const next = new URLSearchParams();
  const view = field(form, "ver");
  if ((INBOX_VIEWS as readonly string[]).includes(view) && view !== "todas") next.set("ver", view);
  const filter = field(form, "filtro");
  if ((INBOX_FILTERS as readonly string[]).includes(filter)) next.set("filtro", filter);
  if (field(form, "ordem") === "espera") next.set("ordem", "espera");
  const area = field(form, "area");
  if (UUID_SHAPE.test(area)) next.set("area", area);
  const holder = field(form, "com");
  if (holder === "onejur" || holder === "me" || holder === "phone" || UUID_SHAPE.test(holder)) next.set("com", holder);
  // The conversation open beside the list stays open while the list is searched or filtered.
  const open = field(form, "c");
  if (UUID_SHAPE.test(open)) next.set("c", open);
  if (query) {
    store.set(INBOX_SEARCH_COOKIE, query, {
      path: "/atendimento",
      maxAge: INBOX_SEARCH_SECONDS,
      sameSite: "strict",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
    next.set("busca", INBOX_SEARCH_MARK);
  } else {
    store.delete({ name: INBOX_SEARCH_COOKIE, path: "/atendimento" });
  }
  const address = next.toString();
  redirect(address ? `/atendimento?${address}` : "/atendimento");
}

/** "Sugerir" (AT-037): nothing to revalidate, the field waits for the suggestion itself. */
export async function askSuggestionAction(
  conversation: string,
): Promise<{ ok: true; id: string } | { ok: false; code: string }> {
  const done = await askSuggestion({ conversation });
  return done.ok ? { ok: true, id: done.data.id } : { ok: false, code: done.code };
}

/** "Enviar depois" (AT-050). */
export async function scheduleAction(conversation: string, body: string, at: string): Promise<Outcome> {
  const done = await scheduleMessage({ conversation, body, at });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

/** Calls off a message for later, or sets aside one that could not go out (AT-050). */
export async function endScheduledAction(id: string): Promise<Outcome> {
  const done = await endScheduled({ id });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/atendimento");
  return { ok: true };
}

/**
 * How the case goes on after a meeting held (parity AT-032), said in the conversation that waits for it: the same act as
 * the case's card, which the database allows a sócio, an advogado or who manages the firm.
 */
export async function decideMeetingAction(
  meeting: string,
  outcome: "seguir" | "remarcar" | "faltou",
): Promise<{ code: string | null }> {
  const done = await decideMeeting({ meeting, outcome });
  if (!done.ok) return { code: done.code };
  revalidatePath("/atendimento");
  return { code: null };
}
