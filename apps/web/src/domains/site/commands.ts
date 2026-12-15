// What a visitor of the public site does, and what the operator writes for it (docs/PLANO.md F8): the contact (D5),
// with the form's rules (a honeypot field, a window per network kept only as an HMAC of the IP, never the IP; limits
// declared once); the site's settings and the contacts' console, by the operator alone, each moving the site's tag.
import { createHmac } from "node:crypto";
import { isValidCnpj } from "@onejur/fields";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { operatorAction, type Envelope } from "../../infra/action.ts";
import { asServer } from "../../infra/db.ts";

/** The limits of the contact form, declared once for the form, the command and the table. */
export const CONTACT_LIMITS = { name: 200, email: 200, message: 5000 } as const;

const contact = z.object({
  name: z.string().trim().min(2).max(CONTACT_LIMITS.name),
  email: z.email().max(CONTACT_LIMITS.email),
  message: z.string().trim().min(2).max(CONTACT_LIMITS.message),
  /** The honeypot: a person never sees it, so a filled one is a robot, answered as if sent. */
  website: z.string().max(200).optional(),
});

/** The network a request came from, as an HMAC with the forms' salt; with no salt, none (and no window). */
export function networkOf(ip: string | null): string | null {
  const salt = process.env.PUBLIC_FORMS_IP_SALT?.trim();
  if (!salt || !ip) return null;
  return createHmac("sha256", salt).update(ip).digest("hex");
}

export async function sendContact(
  input: unknown,
  ip: string | null,
): Promise<{ outcome: "sent" | "too_many" | "invalid" | "failed"; fields?: string[] }> {
  const parsed = contact.safeParse(input);
  if (!parsed.success)
    return { outcome: "invalid", fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] };
  if (parsed.data.website) return { outcome: "sent" };
  try {
    const [row] = await asServer(
      (tx) =>
        tx<{ r: "sent" | "too_many" }[]>`
        select api.site_contact(${parsed.data.name}, ${parsed.data.email}, ${parsed.data.message}, ${networkOf(ip)}) as r`,
    );
    return { outcome: row?.r ?? "failed" };
  } catch {
    return { outcome: "failed" };
  }
}

/** The company that runs OneJur and the site's main action (SP-012, SP-013, SP-031). */
export const saveSiteSettings = operatorAction(
  z.object({
    name: z.string().trim().max(160),
    cnpj: z
      .string()
      .trim()
      .max(20)
      .refine((value) => value.replace(/\D/gu, "") === "" || isValidCnpj(value), { message: "cnpj_invalid" }),
    city: z.string().trim().max(80),
    stage: z.enum(["contact", "signup"]),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: string }[]>`
      select admin.site_settings_save(${input.name}, ${input.cnpj}, ${input.city}, ${input.stage}) as r`;
    return { changed: row?.r === "changed" };
  },
);

export const markLeadAnswered = operatorAction(
  z.object({ lead: z.uuid(), answered: z.boolean() }),
  async (input, { tx }) => {
    await tx`select admin.site_lead_answered(${input.lead}::uuid, ${input.answered})`;
    return {};
  },
);

export const deleteLead = operatorAction(
  z.object({ lead: z.uuid(), reason: z.string().trim().min(4).max(300) }),
  async (input, { tx }) => {
    await tx`select admin.site_lead_delete(${input.lead}::uuid, ${input.reason})`;
    return {};
  },
);

// The help and the blog as the operator's articles (parity SP-028, SP-029; D13): each act in the operator's own
// transaction, on the record; once it committed and what the site shows changed (a published article written again,
// published, taken off, deleted or moved; a category of one renamed or moved), the tag site:artigos moves, and the
// help's and the blog's pages, the frame's links and the site's map are built again at the next visit. The lengths are
// checked by the database, which says which field; the schema only caps what is sent.

type Live = { live: boolean };

/** Moves the site's tag after the act committed, only when the site shows something else. */
async function refreshing<T extends Live>(act: Promise<Envelope<T>>): Promise<Envelope<T>> {
  const done = await act;
  if (done.ok && done.data.live) revalidateTag("site:artigos", "max");
  return done;
}

const writeArticle = operatorAction(
  z.object({
    article: z.uuid().nullable(),
    kind: z.enum(["help", "blog"]),
    slug: z.string().trim().max(200),
    title: z.string().max(400),
    description: z.string().max(600),
    body: z.string().max(70_000),
    group: z.uuid().nullable(),
    author: z.string().max(200),
    tags: z.array(z.string().max(200)).max(20),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ v: { id: string; changed: boolean; live: boolean } }[]>`
      select admin.article_save(${input.article}::uuid, ${input.kind}, ${input.slug}, ${input.title},
                                ${input.description}, ${input.body}, ${input.group}::uuid, ${input.author},
                                ${input.tags}::text[]) as v`;
    if (!row) throw new Error("article_missing");
    return row.v;
  },
);

/** Writes a new article (a draft) or writes one again; the address of a published one never changes. */
export async function saveArticle(input: unknown) {
  return refreshing(writeArticle(input));
}

const publishing = operatorAction(z.object({ article: z.uuid(), publish: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ v: { changed: boolean; live: boolean } }[]>`
      select admin.article_publish(${input.article}::uuid, ${input.publish}) as v`;
  return row?.v ?? { changed: false, live: false };
});

/** Puts an article on the site (the day of publication written by the database) or takes it off. */
export async function publishArticle(input: unknown) {
  return refreshing(publishing(input));
}

const removing = operatorAction(z.object({ article: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ v: Live }[]>`select admin.article_delete(${input.article}::uuid) as v`;
  return row?.v ?? { live: false };
});

/** Deletes an article; a published one leaves the site at once. */
export async function deleteArticle(input: unknown) {
  return refreshing(removing(input));
}

const step = z.union([z.literal(-1), z.literal(1)]);

const moving = operatorAction(z.object({ article: z.uuid(), step }), async (input, { tx }) => {
  const [row] = await tx<{ v: { changed: boolean; live: boolean } }[]>`
    select admin.article_move(${input.article}::uuid, ${input.step}) as v`;
  return row?.v ?? { changed: false, live: false };
});

/** Moves a help article one place up (-1) or down (1) in its category. */
export async function moveArticle(input: unknown) {
  return refreshing(moving(input));
}

const writeGroup = operatorAction(
  z.object({ group: z.uuid().nullable(), slug: z.string().trim().max(200), name: z.string().max(200) }),
  async (input, { tx }) => {
    const [row] = await tx<{ v: { id: string; changed: boolean; live: boolean } }[]>`
      select admin.article_group_save(${input.group}::uuid, ${input.slug}, ${input.name}) as v`;
    if (!row) throw new Error("group_missing");
    return row.v;
  },
);

/** Creates a category of the help, at the end, or renames one. */
export async function saveArticleGroup(input: unknown) {
  return refreshing(writeGroup(input));
}

/** Deletes a category of the help that holds no article. */
export const deleteArticleGroup = operatorAction(z.object({ group: z.uuid() }), async (input, { tx }) => {
  await tx`select admin.article_group_delete(${input.group}::uuid)`;
  return {};
});

const movingGroup = operatorAction(z.object({ group: z.uuid(), step }), async (input, { tx }) => {
  const [row] = await tx<{ v: { changed: boolean; live: boolean } }[]>`
    select admin.article_group_move(${input.group}::uuid, ${input.step}) as v`;
  return row?.v ?? { changed: false, live: false };
});

/** Moves a category of the help one place up (-1) or down (1). */
export async function moveArticleGroup(input: unknown) {
  return refreshing(movingGroup(input));
}
