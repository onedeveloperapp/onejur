// The operator's acts (docs/PLANO.md 4.2): each in the operator's transaction, refused by admin for anyone else.
import { z } from "zod";
import { operatorAction, operatorStepsAction, refusalCode, type Envelope } from "../../infra/action.ts";
import { providerFor } from "../../infra/billing.ts";
import { DatabaseRefusal, operatorBeyondVisit } from "../../infra/db.ts";
import { currentClaims } from "../../infra/session.ts";
import { isProduction } from "../../infra/stand-in.ts";
import { settingRange, supportNumber } from "./views/settings.ts";

/** Invites an address to found a firm (D5); the link comes back at once, to copy. */
export const inviteFounder = operatorAction(
  z.object({ email: z.email().max(254), firm: z.string().trim().min(2).max(120) }),
  async (input, { tx }) => {
    const [row] = await tx<{ invitation_id: string; token: string }[]>`
      select * from admin.invite_founder(${input.email}, ${input.firm})`;
    return { invitation: row?.invitation_id ?? null, token: row?.token ?? null };
  },
);

/** Revokes an open invitation to found a firm. */
export const revokeFounding = operatorAction(z.object({ invitation: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.revoke_founding(${input.invitation})`;
  return null;
});

const note = z.string().max(600);

/** Gives a firm the module it contracted, or takes it away, with a note (parity OP-010; D8). */
export const setFirmModule = operatorAction(
  z.object({ firm: z.uuid(), module: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u), on: z.boolean(), note }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_firm_module(${input.firm}, ${input.module}, ${input.on}, ${input.note}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Marks a firm as a test firm, or takes the mark away, with a note (parity OP-011; D44). */
export const setTestFirm = operatorAction(
  z.object({ firm: z.uuid(), on: z.boolean(), note }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_test_firm(${input.firm}, ${input.on}, ${input.note}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/**
 * Turns a firm's simulators on, or off, with a note (the user, 2026-12-16): on, each stand-in this environment offers
 * takes its vendor's place for the firm; off, the firm reaches the real vendors, as in production. Production never
 * honours a stand-in, so it is never turned on there.
 */
export const setFirmStandIns = operatorAction(
  z.object({ firm: z.uuid(), on: z.boolean(), note }),
  async (input, { tx }) => {
    if (input.on && isProduction()) throw new DatabaseRefusal("stand_ins_in_production");
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_firm_stand_ins(${input.firm}, ${input.on}, ${input.note}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/**
 * Removes every second factor of a person who lost the device (parity OP-015; D4) and ends their sessions, with the
 * reason the trail keeps. Answers how many it removed.
 */
export const resetFactors = operatorAction(
  z.object({ user: z.uuid(), reason: z.string().max(600) }),
  async (input, { tx }) => {
    const [row] = await tx<
      { removed: number }[]
    >`select admin.reset_factors(${input.user}, ${input.reason}) as removed`;
    return { removed: row?.removed ?? 0 };
  },
);

/** Gives the operator role to an account with no firm, or takes it away (parity OP-001; D4), with the note. */
export const setOperator = operatorAction(
  z.object({ user: z.uuid(), on: z.boolean(), note }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_operator(${input.user}, ${input.on}, ${input.note}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Blocks a person's account and ends its sessions, or unblocks it (parity OP-014), with the reason. */
export const setBlocked = operatorAction(
  z.object({ user: z.uuid(), blocked: z.boolean(), reason: z.string().max(600) }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_blocked(${input.user}, ${input.blocked}, ${input.reason}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/**
 * Asks a firm to let the support in (parity OP-019; D41), with the reason the firm reads: who manages it, or a sócio,
 * finds it waiting for them and by e-mail. Refused while the firm already lets the support in.
 */
export const requestSupportAccess = operatorAction(
  z.object({ firm: z.uuid(), reason: z.string().max(400) }),
  async (input, { tx }) => {
    const [row] = await tx<{ request: string }[]>`
      select admin.request_support_access(${input.firm}, ${input.reason}) as request`;
    return { request: row?.request ?? null };
  },
);

/**
 * Opens a support visit to one person of a firm that lets the support in (parity OP-017, OP-013 "Entrar como"), with
 * the reason the person reads on the bell. The next request of this session reads as the person, and writes nothing.
 */
export const openVisit = operatorAction(
  z.object({ user: z.uuid(), reason: z.string().max(600) }),
  async (input, { tx }) => {
    const [row] = await tx<{ visit: string }[]>`select admin.open_visit(${input.user}, ${input.reason}) as visit`;
    return { visit: row?.visit ?? null };
  },
);

/**
 * Ends the operator's visit (parity OP-017), in the one transaction that does not enter it. Answers the firm visited,
 * so the console opens its dossier again, or null when there was no visit.
 */
export async function endVisit(): Promise<Envelope<{ firm: string | null }>> {
  const claims = await currentClaims();
  if (!claims) return { ok: false, code: "no_session" };
  try {
    const firm = await operatorBeyondVisit(claims, async (tx) => {
      const [row] = await tx<{ firm: string | null }[]>`select admin.end_visit() as firm`;
      return row?.firm ?? null;
    });
    return { ok: true, data: { firm }, marks: {} };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

const cents = z.number().int().positive().max(100_000_000).nullable();

/**
 * Writes a plan (parity ID-047, ID-056): its key, name, prices in cents by cycle, whether it is on sale, its limits and
 * position. A new limit reaches the firms on the plan at once; a live subscription keeps the value it was bought at.
 */
export const savePlan = operatorAction(
  z.object({
    key: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u),
    name: z.string().trim().min(2).max(60),
    monthly: cents,
    yearly: cents,
    onSale: z.boolean(),
    limits: z.record(z.string().regex(/^[a-z][a-z0-9_]{1,40}$/u), z.number().int().min(0).max(1_000_000)),
    position: z.number().int().min(0).max(1000),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.save_plan(${input.key}, ${input.name}, ${input.monthly}, ${input.yearly}, ${input.onSale},
                             ${tx.json(input.limits)}::jsonb, ${input.position}) as outcome`;
    return { outcome: row?.outcome ?? "unchanged" };
  },
);

/**
 * Writes a coupon (D6; parity ID-056): its code, a percent or an amount in cents off, the plans it names (none: every
 * plan), the charges it holds for, the most uses, the moment it ends (each none: no limit), whether it is switched on,
 * and why.
 */
export const saveCoupon = operatorAction(
  z.object({
    code: z.string().trim().min(1).max(40),
    percent: z.number().int().min(1).max(99).nullable(),
    amount: cents,
    plans: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u)).max(50),
    charges: z.number().int().min(1).max(60).nullable(),
    maxUses: z.number().int().min(1).max(100_000).nullable(),
    until: z.iso.datetime({ offset: true }).nullable(),
    active: z.boolean(),
    note,
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.save_coupon(${input.code}, ${input.percent}, ${input.amount}, ${input.plans}::text[],
                               ${input.charges}, ${input.maxUses}, ${input.until}, ${input.active},
                               ${input.note}) as outcome`;
    return { outcome: row?.outcome ?? "unchanged" };
  },
);

/** Gives a firm a plan as a courtesy, until a moment or with no end, with a note (parity ID-056; D5). */
export const giveCourtesy = operatorAction(
  z.object({
    firm: z.uuid(),
    plan: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u),
    until: z.iso.datetime({ offset: true }).nullable(),
    note,
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.give_courtesy(${input.firm}, ${input.plan}, ${input.until}, ${input.note}) as outcome`;
    return { outcome: row?.outcome ?? "unchanged" };
  },
);

/** Suspends a firm's subscription, or takes the suspension back, with a note (parity OP-032). */
export const suspendSubscription = operatorAction(
  z.object({ firm: z.uuid(), suspend: z.boolean(), note }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select admin.suspend_subscription(${input.firm}, ${input.suspend}, ${input.note}) as outcome`;
    return { outcome: row?.outcome ?? "unchanged" };
  },
);

/** Ends a firm's courtesy, with a note (parity ID-056): the firm goes back to what governs it without one. */
export const endCourtesy = operatorAction(z.object({ firm: z.uuid(), note }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select admin.end_courtesy(${input.firm}, ${input.note}) as outcome`;
  return { outcome: row?.outcome ?? "unchanged" };
});

type Deletion =
  | {
      outcome: "end_subscription";
      subscription: { id: string; provider: string; provider_subscription_id: string | null };
    }
  | { outcome: "deleted"; firm: "deleted" | "kept" | "none"; files: number };

/**
 * Deletes a person's account at her request (parity OP-016; D10), with the e-mail typed again and the reason: the
 * database refuses or answers the subscription in course of a firm that goes with her; the provider ends it, outside
 * any transaction, and a refusal there deletes nothing; then the database deletes, naming the subscription ended.
 */
export const deleteAccount = operatorStepsAction(
  z.object({ user: z.uuid(), email: z.string().trim().max(254), reason: z.string().max(600) }),
  async (input, { run }) => {
    const attempt = (ended: string | null) =>
      run(async (tx) => {
        const [row] = await tx<{ deletion: Deletion }[]>`
          select admin.delete_account(${input.user}, ${input.email}, ${input.reason}, ${ended}) as deletion`;
        return row!.deletion;
      });
    const first = await attempt(null);
    if (first.outcome === "deleted") return { firm: first.firm, files: first.files };
    const sub = first.subscription;
    if (sub.provider_subscription_id) {
      const ended = await providerFor(sub.provider).cancel(sub.provider_subscription_id);
      if (!ended.ok) throw new DatabaseRefusal("provider_refused");
    }
    const done = await attempt(sub.id);
    if (done.outcome !== "deleted") throw new DatabaseRefusal("subscription_changed");
    return { firm: done.firm, files: done.files };
  },
);

/** Writes a notice to every firm, or corrects one (parity OP-027; D13). Answers its id. */
export const saveAnnouncement = operatorAction(
  z.object({
    announcement: z.uuid().nullable(),
    title: z.string().max(200),
    body: z.string().max(1000),
    level: z.string().max(20),
    link: z.string().max(400),
    starts: z.iso.datetime({ offset: true }).nullable(),
    ends: z.iso.datetime({ offset: true }).nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select admin.save_announcement(${input.announcement}, ${input.title}, ${input.body}, ${input.level}, ${input.link},
        ${input.starts}, ${input.ends}) as id`;
    return { announcement: row?.id ?? null };
  },
);

/** Takes a notice off every page. */
export const withdrawAnnouncement = operatorAction(z.object({ announcement: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.withdraw_announcement(${input.announcement})`;
  return null;
});

/**
 * Links OneJur's own WhatsApp by the QR of WhatsApp Web, or reads the QR again for the number in use (the user,
 * 2026-12-15): the worker makes the session at the platform's OpenWA and writes its QR.
 */
export const beginPlatformLink = operatorAction(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select admin.platform_link_begin() as id`;
  return { link: row?.id ?? null };
});

/** Stops a linking of OneJur's WhatsApp still open. */
export const cancelPlatformLink = operatorAction(z.object({ link: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ done: boolean }[]>`select admin.platform_link_cancel(${input.link}::uuid) as done`;
  return { done: row?.done === true };
});

/** Cuts OneJur's own WhatsApp: nothing more goes to the teams' WhatsApp, and the phone is unlinked at OpenWA. */
export const disconnectPlatformNumber = operatorAction(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ done: boolean }[]>`select admin.platform_number_disconnect() as done`;
  return { done: row?.done === true };
});

/** Changes a number of the platform's configuration, within its range (parity OP-025; rule 4). */
export const saveSetting = operatorAction(
  z.object({ key: z.string().max(60), value: z.number().int() }),
  async (input, { tx }) => {
    const range = settingRange(input.key);
    if (!range) throw new DatabaseRefusal("setting_unknown");
    if (input.value < range.min || input.value > range.max) throw new DatabaseRefusal("setting_invalid");
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_setting(${input.key}, ${tx.json(input.value)}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Where OneJur's own support answers the firms (parity ID-069): a WhatsApp number, an e-mail, either left blank. */
export const saveSupportChannels = operatorAction(
  z.object({ whatsapp: z.string().max(40), email: z.string().trim().max(254) }),
  async (input, { tx }) => {
    const whatsapp = supportNumber(input.whatsapp);
    if (whatsapp === null) throw new DatabaseRefusal("support_whatsapp_invalid");
    if (input.email !== "" && !z.email().safeParse(input.email).success) throw new DatabaseRefusal("email_invalid");
    const channels = { ...(whatsapp ? { whatsapp } : {}), ...(input.email ? { email: input.email } : {}) };
    const [row] = await tx<{ outcome: string }[]>`
      select admin.set_setting('support', ${tx.json(channels)}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Publishes a version of a legal text (parity OP-024, OP-049; D9), frozen and in force at once. Answers its number. */
export const publishConsentTerm = operatorAction(
  z.object({ key: z.string().max(40), title: z.string().max(400), body: z.string().max(200_000) }),
  async (input, { tx }) => {
    const [row] = await tx<{ version: number }[]>`
      select admin.publish_consent_term(${input.key}, ${input.title}, ${input.body}) as version`;
    return { version: row?.version ?? null };
  },
);

const deadJobs = z.object({ kind: z.string().max(80), code: z.string().max(64) });

/** Puts every job of a kind that died with the same error back in the queue, due now (parity OP-053). */
export const retryDeadJobs = operatorAction(deadJobs, async (input, { tx }) => {
  const [row] = await tx<{ count: number }[]>`select admin.retry_dead_jobs(${input.kind}, ${input.code}) as count`;
  return { count: row?.count ?? 0 };
});

/** Takes them out of the queue, with the reason the trail keeps. */
export const discardDeadJobs = operatorAction(
  deadJobs.extend({ reason: z.string().max(600) }),
  async (input, { tx }) => {
    const [row] = await tx<{ count: number }[]>`
      select admin.discard_dead_jobs(${input.kind}, ${input.code}, ${input.reason}) as count`;
    return { count: row?.count ?? 0 };
  },
);

/** Answers a person's request to delete their account without deleting it (parity OP-A18). */
export const declineDeletion = operatorAction(
  z.object({ request: z.uuid(), answer: z.string().max(600) }),
  async (input, { tx }) => {
    await tx`select admin.decline_deletion(${input.request}, ${input.answer})`;
    return null;
  },
);
