// The invented people and firms of a journey (CLAUDE.md, Safety: invented people only): accounts made confirmed through
// Supabase's admin API, firms written as the operator's invitation and the setup would leave them, the second factor
// answered by a TOTP computed here from the key the enrolment page shows, and the cleanup that deletes everything the
// journey made, the firms and people its screens made included, whatever came of it. It prints no password, key,
// token or address: a failure says its code only.
import crypto from "node:crypto";
import type { Page } from "@playwright/test";
import postgres, { type Sql } from "postgres";
import { safeError, setting } from "./ambiente.ts";

export interface Pessoa {
  id: string;
  email: string;
  password: string;
  name: string;
  /** The second factor's key, once the enrolment page gave it; kept in memory only. */
  secret: string | null;
}

const local = (url: string) => /@(?:localhost|127\.0\.0\.1)(?::\d+)?\//u.test(url);

/** The database the app under test uses (E2E_DATABASE_URL, or DATABASE_URL of .env.local). */
export function openDatabase(): Sql {
  const url = setting("E2E_DATABASE_URL", "DATABASE_URL");
  return postgres(url, {
    max: 2,
    prepare: false,
    ssl: local(url) ? false : "require",
    connect_timeout: 15,
    idle_timeout: 20,
    onnotice: () => {},
  });
}

/** The six digits of a TOTP (RFC 6238, SHA-1, 30 s) for a base32 key. */
export function totp(base32: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of base32.replace(/=+$/u, "").toUpperCase().replace(/\s/gu, "")) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  }
  const key = Buffer.from((bits.match(/.{8}/gu) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = crypto.createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Waits for a read of the database to answer what is wanted, once a second, up to `seconds`. */
export async function until<T>(read: () => Promise<T>, ok: (value: T) => boolean, seconds = 60): Promise<T> {
  const end = Date.now() + seconds * 1000;
  let last = await read();
  while (!ok(last) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 1000));
    last = await read();
  }
  return last;
}

export class Inventados {
  readonly tag = crypto.randomBytes(3).toString("hex");
  readonly sql: Sql;
  private readonly firms: string[] = [];
  private readonly base = new URL(setting("E2E_SUPABASE_URL", "SUPABASE_URL")).origin;
  private readonly secret = setting("E2E_SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEY");
  private checked = false;

  constructor() {
    this.sql = openDatabase();
  }

  /** Refuses a database marked as production: the journeys write and delete there. */
  async ready(): Promise<void> {
    if (this.checked) return;
    const [row] = await this.sql<{ name: string | null }[]>`
      select case when to_regclass('ops.environment') is null then null else (select name from ops.environment) end as name`;
    if (row?.name === "producao") throw new Error("The journeys never run against a database marked producao.");
    this.checked = true;
  }

  /** An invented address of this run, under .test, which no mail server answers. */
  email(who: string): string {
    return `${who}.${this.tag}@exemplo.test`;
  }

  private async admin(pathname: string, method: string, body?: unknown): Promise<unknown> {
    const r = await fetch(`${this.base}${pathname}`, {
      method,
      headers: { apikey: this.secret, authorization: `Bearer ${this.secret}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok)
      throw new Error(`${method} ${pathname.split("?")[0]!.replace(/[0-9a-f-]{36}/gu, ":id")} answered ${r.status}`);
    const text = await r.text();
    return text ? (JSON.parse(text) as unknown) : null;
  }

  /** An invented account, its address confirmed; its password stays in memory. */
  async person(who: string, name: string): Promise<Pessoa> {
    await this.ready();
    const email = this.email(who);
    const password = `Jo-${crypto.randomBytes(12).toString("base64url")}`;
    const made = (await this.admin("/auth/v1/admin/users", "POST", {
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    })) as { id: string };
    return { id: made.id, email, password, name, secret: null };
  }

  /** An invented operator of the platform. */
  async operator(name = "Otávio Exemplo"): Promise<Pessoa> {
    const one = await this.person("operador", name);
    await this.sql`insert into ops.operators (user_id) values (${one.id})`;
    return one;
  }

  /**
   * An invented firm with its owner as a partner, on the courtesy plan, its setup and the owner's answered unless
   * asked otherwise: the state the operator's invitation and the setup leave a firm in. On the simulators, as the
   * operator keeps them for an invented firm.
   */
  async firm(owner: Pessoa, name: string, options: { setup?: boolean; test?: boolean } = {}): Promise<string> {
    const [f] = await this.sql<{ id: string }[]>`
      insert into core.firms (name, created_by, stand_ins_since) values (${name}, ${owner.id}, now()) returning id`;
    const id = f!.id;
    this.firms.push(id);
    await this.sql`
      insert into core.memberships (org_id, user_id, role, firm_function) values (${id}, ${owner.id}, 'owner', 'socio')`;
    await this.sql`
      insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
      select ${id}, key, 'founding', limits, case when ${Boolean(options.test)} then now() end
      from billing.plans where key = 'cortesia'`;
    if (options.setup !== false) {
      await this.sql`update core.firms set setup_answered_at = now() where id = ${id}`;
      await this.sql`update core.memberships set setup_answered_at = now() where org_id = ${id}`;
      // What the setup's steps leave: an approved profile and the firm's answer of how it works, before which the
      // turn serves no one new (AT-027). The profile first, so the answer queues no draft of it.
      await this.sql`
        insert into core.firm_personalities (org_id, version, profile, examples, status, approved_by, approved_at)
        values (${id}, 1, '{}'::jsonb, '[]'::jsonb, 'approved', ${owner.id}, now())`;
      await this.sql`
        insert into core.firm_operation (org_id, states, answered_at, answered_by) values (${id}, '{GO}', now(), ${owner.id})
        on conflict (org_id) do update set answered_at = excluded.answered_at, answered_by = excluded.answered_by`;
    }
    return id;
  }

  /**
   * A firm a journey's screens made, so the cleanup deletes it too, put on the simulators at once: a firm founded by the
   * screens starts on the real vendors, and an invented one never reaches them.
   */
  async adopt(firm: string): Promise<void> {
    if (!this.firms.includes(firm)) this.firms.push(firm);
    await this.sql`update core.firms set stand_ins_since = now() where id = ${firm} and stand_ins_since is null`;
  }

  /** Deletes every firm and person of this run, and what hangs on them outside a firm (the invitations). */
  async cleanup(): Promise<{ people: number; firms: number }> {
    const sql = this.sql;
    const pattern = `%.${this.tag}@exemplo.test`;
    let failure: string;
    try {
      const people = (await sql<{ id: string }[]>`select id from auth.users where email like ${pattern}`).map(
        (r) => r.id,
      );
      const firms = (
        await sql<{ id: string }[]>`
          select id from core.firms where id = any(${this.firms}::uuid[]) or created_by = any(${people}::uuid[])`
      ).map((r) => r.id);
      if (firms.length) {
        const objects = await sql<{ bucket: string; path: string }[]>`
          select bucket, path from docs.files where org_id = any(${firms}::uuid[])`;
        for (const { bucket, path } of objects) {
          await fetch(`${this.base}/storage/v1/object/${bucket}`, {
            method: "DELETE",
            headers: {
              apikey: this.secret,
              authorization: `Bearer ${this.secret}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({ prefixes: [path] }),
          }).catch(() => null);
        }
        await sql`delete from ops.jobs where org_id = any(${firms}::uuid[])`;
      }
      await sql.begin(async (tx) => {
        await tx`select set_config('app.erasure', 'on', true)`;
        if (firms.length) await tx`delete from ops.audit_events where org_id = any(${firms}::uuid[])`;
        if (firms.length) await tx`delete from core.firms where id = any(${firms}::uuid[])`;
        if (people.length) await tx`delete from ops.audit_events where actor_id = any(${people}::uuid[])`;
      });
      const invitations = (
        await sql<{ id: string }[]>`select id::text as id from core.invitations where email like ${pattern}`
      ).map((r) => r.id);
      if (invitations.length) {
        await sql`
          delete from ops.jobs where key in (
            select id::text from ops.outbound_notices where kind = 'core.invitation' and subject_id = any(${invitations}))`;
        await sql`delete from ops.outbound_notices where kind = 'core.invitation' and subject_id = any(${invitations})`;
        await sql`delete from core.access_links where subject_type = 'invitation' and subject_id = any(${invitations})`;
        await sql`delete from core.invitations where id = any(${invitations}::uuid[])`;
      }
      // The admin API refused a delete once while journeys ran at once (2026-12-15), and the worker may write a
      // person's event after the cleanup cleared them: each person is tried again, their events cleared first.
      for (const id of people) {
        for (let attempt = 0; attempt < 4; attempt += 1) {
          const gone = await this.admin(`/auth/v1/admin/users/${id}`, "DELETE")
            .then(() => true)
            .catch(() => false);
          if (gone) break;
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
          await sql.begin(async (tx) => {
            await tx`select set_config('app.erasure', 'on', true)`;
            await tx`delete from ops.audit_events where actor_id = ${id}`;
          });
        }
      }
      const [left] = await sql<{ people: number; firms: number }[]>`
        select (select count(*)::int from auth.users where email like ${pattern}) as people,
               (select count(*)::int from core.firms where id = any(${firms}::uuid[])) as firms`;
      return left ?? { people: 0, firms: 0 };
    } catch (error) {
      failure = safeError(error);
    } finally {
      await sql.end({ timeout: 5 }).catch(() => null);
    }
    throw new Error(`The cleanup of the invented data failed: ${failure}`);
  }
}

/** Answers the second factor where the page asks it: the enrolment (the key read from the page) or the challenge. */
export async function answerFactor(page: Page, one: Pessoa): Promise<void> {
  const at = new URL(page.url()).pathname;
  if (at !== "/fator" && at !== "/entrar/fator") return;
  if (at === "/fator") one.secret = (await page.locator("code").first().innerText()).trim();
  if (!one.secret) throw new Error("The challenge of the second factor came before its enrolment.");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.getByLabel("Código de seis números").fill(totp(one.secret));
    // The field sends the code by itself at the sixth digit (the kit's CodeField); "Confirmar" is pressed only when the
    // page is still there, as a person whose code did not go would.
    const sent = await page
      .waitForURL((url) => !url.pathname.endsWith("/fator"), { timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    if (!sent)
      await page
        .getByRole("button", { name: "Confirmar" })
        .click({ timeout: 5_000 })
        .catch(() => null);
    const left =
      sent ||
      (await page
        .waitForURL((url) => !url.pathname.endsWith("/fator"), { timeout: 20_000 })
        .then(() => true)
        .catch(() => false));
    if (left) return;
    // A code already used in this window (the enrolment's) is refused once: the next window's code goes.
    await page.waitForTimeout(31_000 - (Date.now() % 30_000));
  }
  throw new Error("The second factor was not accepted.");
}

/** Signs in with the password and the second factor, then opens `path`. */
export async function signIn(page: Page, one: Pessoa, path = "/inicio"): Promise<void> {
  await page.goto(path);
  if (new URL(page.url()).pathname !== "/entrar") await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(one.email);
  await page.getByLabel("Senha").fill(one.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => url.pathname !== "/entrar", { timeout: 30_000 });
  await answerFactor(page, one);
  if (new URL(page.url()).pathname !== path) await page.goto(path);
}
