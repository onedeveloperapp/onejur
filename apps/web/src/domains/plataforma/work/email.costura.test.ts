// The e-mail to the operators, end to end against the embedded database (docs/PLANO.md 4.5): failures past the limit,
// the tick's alert, the worker woken by the queue, the provider in memory in Resend's place; and the send's rules one
// by one through the handler itself: a retry sends once under the same key, a key seen with another message leaves
// the notice unconfirmed, a refusal fails it. Other seam files leave alerts behind, so each test reads its own.
import { FakeEmailSender } from "@onejuri/email";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { replaceEmailSender } from "../../../infra/email.ts";
import { noticeKey, type NoticeRow } from "../../../infra/notices.ts";
import { registry } from "../../../infra/worker/registry.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import type { JobContext, JobRow } from "../../../infra/worker/types.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the e-mail to the operators", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let fake: FakeEmailSender;
  const running: RunningWorker[] = [];

  beforeAll(() => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });
  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceEmailSender(null);
    delete process.env.ALERT_EMAIL_TO;
  });
  afterAll(async () => {
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  /**
   * An alert past its limit, raised as the tick raises it: the notice's id and the job's row. A worker's tick may be
   * raising it at the same moment (its alerts_raise skips what another holds), so the notice is awaited, not assumed.
   */
  async function raise(where: string): Promise<{ notice: string; job: JobRow }> {
    for (let i = 0; i < 5; i += 1) await admin`select private.alert_count('app_failure', ${where}, '23505')`;
    let notice: { id: string } | undefined;
    for (const until = Date.now() + 5_000; !notice && Date.now() < until;) {
      await admin`select private.alerts_raise()`;
      [notice] = await admin<{ id: string }[]>`
        select id from ops.outbound_notices where kind = 'ops.alert' and subject_id = ${`app_failure:${where}`}`;
      if (!notice) await new Promise((r) => setTimeout(r, 50));
    }
    const [job] = await admin<JobRow[]>`
      select id, kind, lane, org_id, key, payload, attempts, locked_until from ops.jobs
      where kind = 'ops.email_send' and key = ${notice!.id}`;
    return { notice: notice!.id, job: job! };
  }

  /** The handler as the runtime calls it, with its effect applied in the worker's own transaction. */
  async function run(job: JobRow, attempts: number) {
    const ctx: JobContext = {
      job: { ...job, attempts },
      sql: work,
      signal: new AbortController().signal,
      log: () => {},
    };
    const effect = await handlers["ops.email_send"]!(ctx);
    if (effect) await work.begin((tx) => effect(tx));
  }

  const stateOf = async (notice: string) =>
    (
      await admin<{ state: string; reason: string | null }[]>`
      select state, reason from ops.outbound_notices where id = ${notice}`
    )[0];

  it("wakes on the alert and writes the operators once, with the numbers and never the failure's text", async () => {
    fake = new FakeEmailSender();
    replaceEmailSender(fake);
    process.env.ALERT_EMAIL_TO = "operador@example.com, plantao@example.com";
    const send = registry().filter((kind) => kind.lane === "send");
    running.push(
      await startWorker({ process: "t-email", lanes: ["send"], kinds: send, work, session, tickMs: 60_000 }),
    );
    const { notice } = await raise("action:/teste/acordar");
    const until = Date.now() + 5_000;
    while (Date.now() < until && (await stateOf(notice))?.state !== "sent") await new Promise((r) => setTimeout(r, 50));
    // The provider in memory stands in for Resend here, and the notice says it reached nobody.
    expect(await stateOf(notice)).toEqual({ state: "sent", reason: "simulated" });
    const mine = fake.sent.filter((entry) => entry.message.subject.includes("action:/teste/acordar"));
    expect(mine).toHaveLength(1);
    const [{ message }] = mine as [(typeof mine)[number]];
    expect(message.to).toEqual(["operador@example.com", "plantao@example.com"]);
    expect(message.subject).toBe("Onejuri: falhas em action:/teste/acordar");
    expect(message.text).toContain("action:/teste/acordar falhou 5 vezes na janela de 15 minutos");
    expect(message.text).toContain("com o código 23505");
    expect(message.html).toContain("O app falhou mais do que devia");
    expect(message.tags).toEqual([{ name: "kind", value: "ops_alert" }]);
  });

  it("sends once when the provider did not answer and the job tries again under the same key", async () => {
    fake = new FakeEmailSender().script({ kind: "retry", code: "timeout" });
    replaceEmailSender(fake);
    process.env.ALERT_EMAIL_TO = "operador@example.com";
    const { notice, job } = await raise("action:/teste/repetir");
    await expect(run(job, 1)).rejects.toMatchObject({ code: "timeout" });
    expect((await stateOf(notice))?.state).toBe("sending");
    await run(job, 2);
    await run(job, 3);
    expect(await stateOf(notice)).toEqual({ state: "sent", reason: "simulated" });
    const keys = fake.sent
      .filter((e) => e.message.subject.includes("action:/teste/repetir"))
      .map((e) => e.message.idempotencyKey);
    expect(keys).toHaveLength(1);
    const [row] = await admin<NoticeRow[]>`select id, reserved_at from ops.outbound_notices where id = ${notice}`;
    expect(keys[0]).toBe(noticeKey(row!));
  });

  it("leaves the notice unconfirmed when the key had come with another message, and fails it on a refusal", async () => {
    fake = new FakeEmailSender();
    replaceEmailSender(fake);
    process.env.ALERT_EMAIL_TO = "operador@example.com";
    const seen = await raise("action:/teste/visto");
    const [row] = await admin<NoticeRow[]>`select id, reserved_at from ops.outbound_notices where id = ${seen.notice}`;
    await fake.send({
      to: ["operador@example.com"],
      subject: "outra",
      html: "<p>x</p>",
      text: "x",
      idempotencyKey: noticeKey(row!),
    });
    await run(seen.job, 1);
    expect(await stateOf(seen.notice)).toEqual({ state: "unconfirmed", reason: "invalid_idempotent_request" });

    process.env.ALERT_EMAIL_TO = "sem-arroba";
    const refused = await raise("action:/teste/recusa");
    await run(refused.job, 1);
    expect(await stateOf(refused.notice)).toEqual({ state: "failed", reason: "recipient_invalid" });
  });

  it("skips the notice when nobody is set to receive alerts", async () => {
    fake = new FakeEmailSender();
    replaceEmailSender(fake);
    const { notice, job } = await raise("action:/teste/ninguem");
    await run(job, 1);
    expect(await stateOf(notice)).toEqual({ state: "skipped", reason: "nothing_to_send" });
    expect(fake.sent).toHaveLength(0);
  });
});
