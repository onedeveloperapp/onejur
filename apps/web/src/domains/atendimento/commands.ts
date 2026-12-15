// The commands of the attendance (docs/PLANO.md F4): each through action(), one transaction, the database checking the
// firm, the role, the second factor and the visit again; and the door a vendor's delivery enters by, its signature
// checked over the raw body before anything is read (parity AT-001, AT-006).
import { inboundMediaDelivery, inboundTextDelivery } from "@onejur/whatsapp/simulator";
import { parseWebhook, verifySignature } from "@onejur/whatsapp/webhook";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { asServer } from "../../infra/db.ts";
import { objectStore } from "../../infra/storage.ts";
import { deliverySecret, whatsappSimulatorOn } from "../../infra/whatsapp.ts";

/** Connects the simulator as the firm's WhatsApp (AT-006): only where it stands, never in production. */
const connectSimulator = action(z.object({}), async (_input, { tx }) => {
  const id = `sim-${randomBytes(6).toString("hex")}`;
  const phone = `55629${String(10_000_000 + Math.floor(Math.random() * 89_999_999))}`;
  const [row] = await tx<{ id: string }[]>`
    select api.whatsapp_connect(null, 'simulator', ${id}, null, ${phone}, 'Simulador') as id`;
  return { number: row!.id, phoneNumberId: id };
});

export async function connectWhatsappSimulator(): Promise<
  { ok: true; data: { number: string; phoneNumberId: string } } | { ok: false; code: string }
> {
  if (!whatsappSimulatorOn()) return { ok: false, code: "simulator_off" };
  const done = await connectSimulator({});
  return done.ok ? { ok: true, data: done.data } : { ok: false, code: done.code };
}

/** Disconnects the firm's WhatsApp (AT-009): cut here first; the conversations stay. */
export const disconnectWhatsapp = action(z.object({ number: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ done: boolean }[]>`select api.whatsapp_disconnect(${input.number}::uuid) as done`;
  return { done: row?.done === true };
});

/**
 * Who manages the firm links the firm's number by the QR of WhatsApp Web, after reading its risk (the user, 2026-12-15:
 * the way of the pilot): the worker makes the session at the platform's OpenWA and writes its QR on the linking.
 */
export const beginWebLink = action(z.object({ accept: z.literal(true) }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.web_link_begin(${input.accept}) as id`;
  return { link: row!.id };
});

/** Who manages the firm stops a linking by QR still open; a session made for it alone is ended at OpenWA. */
export const cancelWebLink = action(z.object({ link: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ done: boolean }[]>`select api.web_link_cancel(${input.link}::uuid) as done`;
  return { done: row?.done === true };
});

/**
 * Who manages the firm accepts the risk of WhatsApp Web for the process notices out of the 24 hours, or takes the
 * acceptance back (D34, D55): recorded in the firm and in the audit.
 */
export const acceptWebRisk = action(z.object({ accept: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ accepted: boolean }[]>`select api.web_risk_accept(${input.accept}) as accepted`;
  return { accepted: row?.accepted === true };
});

/** A person of the firm stops a person's process notices because the client asked, or takes them back (AT-058). */
export const stopNotices = action(
  z.object({ case: z.uuid(), person: z.uuid(), stop: z.boolean() }),
  async (input, { tx }) => {
    const [row] = await tx<{ stopped: boolean }[]>`
      select api.notices_stop(${input.case}::uuid, ${input.person}::uuid, ${input.stop}) as stopped`;
    return { stopped: row?.stopped === true };
  },
);

/** The name of the firm's virtual assistant, or none (AT-025). */
export const saveAttendant = action(z.object({ name: z.string().trim().max(60) }), async (input, { tx }) => {
  const [row] = await tx<{ name: string | null }[]>`select api.attendant_save(${input.name || null}) as name`;
  return { name: row?.name ?? null };
});

/** A colleague outside the firm, added or changed, with the areas OneJur refers them in (AT-028). */
export const saveColleague = action(
  z.object({
    id: z.uuid().nullable(),
    name: z.string().trim().max(120),
    oabUf: z.string().trim().max(2),
    oabNumber: z.string().trim().max(8),
    city: z.string().trim().max(80),
    phone: z.string().trim().max(20),
    email: z.string().trim().max(254),
    areas: z.array(z.string().max(40)).max(20),
    aware: z.boolean(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.colleague_save(${input.id}::uuid, ${input.name}, ${input.oabUf}, ${input.oabNumber}, ${input.city},
                                ${input.phone || null}, ${input.email || null}, ${input.areas}::text[],
                                ${input.aware}) as id`;
    return { id: row!.id };
  },
);

/** A colleague taken off the firm's list; the referrals made stay (AT-028). */
export const removeColleague = action(z.object({ id: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ done: boolean }[]>`select api.colleague_remove(${input.id}::uuid) as done`;
  return { done: row?.done === true };
});

/** A lawyer's way of meeting clients and weekly hours, all at once (AT-032, AT-057). */
export const saveMeetingHours = action(
  z.object({
    user: z.uuid(),
    minutes: z.number().int(),
    gap: z.number().int(),
    mode: z.enum(["call", "video", "office"]),
    link: z.string().trim().max(300),
    spans: z
      .array(z.object({ dia: z.number().int().min(0).max(6), de: z.string().max(5), ate: z.string().max(5) }))
      .max(21),
  }),
  async (input, { tx }) => {
    const data = {
      minutos: input.minutes,
      intervalo: input.gap,
      forma: input.mode,
      link: input.link,
      horarios: input.spans,
    };
    const [row] = await tx<{ n: number }[]>`
      select api.meeting_hours_save(${input.user}::uuid, ${tx.json(data as never)}::jsonb) as n`;
    return { spans: row?.n ?? 0 };
  },
);

/** How the case goes on after a meeting held: go on, another meeting, or the client did not come (AT-032). */
export const decideMeeting = action(
  z.object({ meeting: z.uuid(), outcome: z.enum(["seguir", "remarcar", "faltou"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string | null }[]>`
      select api.meeting_decide(${input.meeting}::uuid, ${input.outcome}) as id`;
    return { next: row?.id ?? null };
  },
);

/** A firm's own text of one of OneJur's messages, as a new version; an empty text goes back to the platform's (AT-026). */
export const saveFirmMessage = action(
  z.object({ key: z.string().max(40), body: z.string().max(1000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ version: number }[]>`
      select api.firm_message_save(${input.key}, ${input.body || null}) as version`;
    return { version: row?.version ?? 0 };
  },
);

/** A device where the person allows the browser's notices, or turns them off there (AT-054). */
export const savePushDevice = action(
  z.object({
    endpoint: z.string().max(1000),
    p256dh: z.string().max(100),
    auth: z.string().max(32),
    label: z.string().max(80),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ n: number }[]>`
      select api.push_device_save(${input.endpoint}, ${input.p256dh}, ${input.auth}, ${input.label || null}) as n`;
    return { devices: row?.n ?? 0 };
  },
);

export const removePushDevice = action(z.object({ endpoint: z.string().max(1000) }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.push_device_remove(${input.endpoint}) as n`;
  return { devices: row?.n ?? 0 };
});

/** A person of the firm writes to a client (AT-013, AT-020): reserved in the outbox, sent by the worker. */
export const sendMessage = action(
  z.object({ conversation: z.uuid(), body: z.string().trim().max(4096) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select api.message_send(${input.conversation}::uuid, ${input.body}) as id`;
    return { id: row!.id };
  },
);

/** A person takes a conversation from OneJur, gives it back, or reads it (AT-020). */
export const holdConversation = action(
  z.object({ conversation: z.uuid(), hold: z.enum(["take", "give_back", "read"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ holder: string }[]>`
      select api.conversation_hold(${input.conversation}::uuid, ${input.hold}) as holder`;
    return { holder: row?.holder ?? "onejur" };
  },
);

/** A conversation passed to a colleague, with a note if one is written (AT-020). */
export const passConversation = action(
  z.object({ conversation: z.uuid(), to: z.uuid(), note: z.string().max(1000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ name: string }[]>`
      select api.conversation_pass(${input.conversation}::uuid, ${input.to}::uuid, ${input.note}) as name`;
    return { name: row?.name ?? "" };
  },
);

/**
 * A vendor's delivery (AT-001, AT-006): its signature checked over the raw body with the provider's secret before it
 * is read; what it says applied in one transaction. A delivery with no valid signature is nothing.
 */
export async function receiveDelivery(
  provider: "meta" | "simulator",
  rawBody: string,
  signature: string | null,
): Promise<{ ok: true; applied: number } | { ok: false; code: "unsigned" | "unreadable" | "failed" }> {
  const secret = deliverySecret(provider);
  if (!secret || !verifySignature(rawBody, signature, secret)) return { ok: false, code: "unsigned" };
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { ok: false, code: "unreadable" };
  }
  return apply(provider, parseWebhook(body));
}

async function apply(provider: "meta" | "simulator", events: unknown[]) {
  if (events.length === 0) return { ok: true as const, applied: 0 };
  try {
    const [row] = await asServer(
      (tx) => tx<{ n: number }[]>`select api.whatsapp_deliver(${provider}, ${tx.json(events as never)}::jsonb) as n`,
    );
    return { ok: true as const, applied: Number(row?.n ?? 0) };
  } catch {
    return { ok: false as const, code: "failed" as const };
  }
}

/**
 * The simulator's page plays a client writing to a simulated number (AT-006): the delivery the vendor would post, read
 * by the same parser and applied as the simulator's, which only touches simulated numbers.
 */
export async function simulateClient(input: {
  phoneNumberId: string;
  phone: string;
  name: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  if (!whatsappSimulatorOn()) return { ok: false, code: "simulator_off" };
  const parsed = z
    .object({
      phoneNumberId: z.string().regex(/^sim-[a-f0-9]{8,32}$/u),
      phone: z.string().regex(/^[0-9]{10,15}$/u),
      name: z.string().trim().min(1).max(120),
      text: z.string().trim().min(1).max(4096),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const payload = inboundTextDelivery(
    { wabaId: "sim-waba", phoneNumberId: parsed.data.phoneNumberId, displayPhoneNumber: "5562900000000" },
    { phone: parsed.data.phone, name: parsed.data.name },
    parsed.data.text,
  );
  const done = await apply("simulator", parseWebhook(payload));
  return done.ok ? { ok: true } : { ok: false, code: done.code };
}

/**
 * The simulator's page sends a file as a client would (AT-006, AT-012): its bytes kept by the simulator under a path of
 * its own, which stands for the vendor's media id; the delivery then applied as the simulator's, and the worker fetches
 * it as it fetches the vendor's.
 */
export async function simulateClientFile(input: {
  phoneNumberId: string;
  phone: string;
  name: string;
  fileName: string;
  mime: string;
  bytes: Uint8Array;
  caption: string;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  if (!whatsappSimulatorOn()) return { ok: false, code: "simulator_off" };
  const parsed = z
    .object({
      phoneNumberId: z.string().regex(/^sim-[a-f0-9]{8,32}$/u),
      phone: z.string().regex(/^[0-9]{10,15}$/u),
      name: z.string().trim().min(1).max(120),
      fileName: z.string().trim().min(1).max(200),
      mime: z.string().regex(/^[a-z]+\/[a-z0-9.+-]+$/u),
      caption: z.string().trim().max(1000),
    })
    .safeParse(input);
  if (!parsed.success || input.bytes.length === 0 || input.bytes.length > 31_457_280) {
    return { ok: false, code: "invalid" };
  }
  const path = `sim/${parsed.data.phoneNumberId}/${randomUUID()}`;
  const kept = await objectStore().write(path, input.bytes, parsed.data.mime);
  if (!kept.ok) return { ok: false, code: "failed" };
  const payload = inboundMediaDelivery(
    { wabaId: "sim-waba", phoneNumberId: parsed.data.phoneNumberId, displayPhoneNumber: "5562900000000" },
    { phone: parsed.data.phone, name: parsed.data.name },
    {
      kind: parsed.data.mime.startsWith("image/") ? "image" : "document",
      id: `sim:${path}`,
      mimeType: parsed.data.mime,
      filename: parsed.data.fileName,
      caption: parsed.data.caption || null,
    },
  );
  const done = await apply("simulator", parseWebhook(payload));
  return done.ok ? { ok: true } : { ok: false, code: done.code };
}

/** A person of the firm writes a note in a conversation, citing people of the firm (AT-050, AT-056). */
export const addNote = action(
  z.object({ conversation: z.uuid(), body: z.string().trim().max(4000), mentions: z.array(z.uuid()).max(20) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.note_add(${input.conversation}::uuid, ${input.body}, ${input.mentions}::uuid[]) as id`;
    return { id: row!.id };
  },
);

/** A ready answer of the firm kept, new or changed (AT-056). */
export const saveQuickReply = action(
  z.object({ id: z.uuid().nullable(), shortcut: z.string().trim().max(30), body: z.string().trim().max(4096) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.quick_reply_save(${input.id}::uuid, ${input.shortcut}, ${input.body}) as id`;
    return { id: row!.id };
  },
);

/** A ready answer of the firm removed (AT-056). */
export const removeQuickReply = action(z.object({ id: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ done: boolean }[]>`select api.quick_reply_remove(${input.id}::uuid) as done`;
  return { done: row?.done === true };
});

/** A room of the team created, or renamed with who is in (AT-055). */
export const saveRoom = action(
  z.object({ room: z.uuid().nullable(), name: z.string().trim().max(60), members: z.array(z.uuid()).max(100) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.room_save(${input.room}::uuid, ${input.name}, ${input.members}::uuid[]) as id`;
    return { id: row!.id };
  },
);

/** A room archived with why, or brought back (AT-055). */
export const archiveRoom = action(
  z.object({ room: z.uuid(), archive: z.boolean(), reason: z.string().trim().max(300).optional().default("") }),
  async (input, { tx }) => {
    await tx`select api.room_archive(${input.room}::uuid, ${input.archive}, ${input.reason || null})`;
    return null;
  },
);

/** A person in a room writes in it, citing people of the room (AT-055). */
export const postInRoom = action(
  z.object({ room: z.uuid(), body: z.string().trim().max(4000), mentions: z.array(z.uuid()).max(20) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.room_post(${input.room}::uuid, ${input.body}, ${input.mentions}::uuid[]) as id`;
    return { id: row!.id };
  },
);

/** A person read a room up to now (AT-055). */
export const readRoom = action(z.object({ room: z.uuid() }), async (input, { tx }) => {
  await tx`select api.room_read(${input.room}::uuid)`;
  return null;
});

/** A message written on the attendant's test phone (parity AT-038): a new test conversation, or the next of one. */
export const sayToAttendantTest = action(
  z.object({
    test: z.string().uuid().nullable(),
    text: z.string().max(1000),
    case: z.string().uuid().nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.attendant_test_say(${input.test}::uuid, ${input.text}, ${input.case}::uuid) as id`;
    return { id: row?.id ?? "" };
  },
);

/** "Sugerir" in a conversation (parity AT-037): the firm's AI writes the next message for the person to read. */
export const askSuggestion = action(z.object({ conversation: z.string().uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.conversation_suggest(${input.conversation}::uuid) as id`;
  return { id: row?.id ?? "" };
});

/** "Enviar depois" (parity AT-050): a person's message kept to go at an instant, under the rules of that moment. */
export const scheduleMessage = action(
  z.object({ conversation: z.uuid(), body: z.string().trim().max(4096), at: z.iso.datetime({ offset: true }) }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.message_schedule(${input.conversation}::uuid, ${input.body}, ${input.at}::timestamptz) as id`;
    return { id: row?.id ?? "" };
  },
);

/** Its author calls off a message for later, or sets aside one that could not go out (AT-050). */
export const endScheduled = action(z.object({ id: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ r: string }[]>`select api.message_schedule_end(${input.id}::uuid) as r`;
  return { result: row?.r ?? "" };
});
