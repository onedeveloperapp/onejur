// The firm's filing queue (parity TB-084, TB-087, TB-089; docs/PLANO.md F6, /protocolo): each court's system with its
// lawsuits planned there in five numbers (ready, being built, held, with no package, in a batch), the reader's way there, and the
// ready packages they sign, filed as one batch by their way; the batches in course, whose turn it is, and those that
// stopped. A test firm's filings go to the test court, never a real court's screen. Who decides for the firm says the
// ways its lawyers may file by.
import { StackIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  readFilingQueue,
  tribunaisHas as has,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type QueueBatch,
  type QueueSystem,
  type QueueUnknown,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import {
  Approve,
  BatchCode,
  CloudSignature,
  ConfirmHeld,
  CourtLogin,
  ExtensionLink,
  FirmWays,
  MyWay,
  NotFiled,
  StopBatch,
  type QueueWords,
} from "./queue-acts.tsx";

export const metadata = { title: t("queue.title") };

const k = (key: string, values?: Record<string, string | number>) => t(key as TribunaisKey, values);
const ERRORS = [
  "not_allowed",
  "not_in_visit",
  "way_unknown",
  "way_not_allowed",
  "way_not_here",
  "system_unknown",
  "way_is_hand",
  "way_not_ready",
  "batch_empty",
  "batch_not_ready",
  "batch_not_found",
  "factor_required",
  "court_login_missing",
  "batch_not_asking",
  "code_invalid",
  "submission_not_found",
  "submission_not_held",
  "submission_not_unknown",
  "extension_not_linked",
  "link_not_found",
];

function words(): QueueWords {
  return {
    ways: { browser: k("queue.way.browser"), extension: k("queue.way.extension"), hand: k("queue.way.hand") },
    waySave: k("queue.way_choose"),
    waySaved: k("queue.way_saved"),
    way: k("queue.way"),
    approve: k("queue.approve", { count: "{count}" }),
    approved: k("queue.approved"),
    firmSave: k("ways.save"),
    firmSaved: k("ways.saved"),
    stop: k("queue.batch_stop"),
    stopped: k("queue.batch_stopped"),
    loginUser: k("login.user"),
    loginPassword: k("login.password"),
    loginGive: k("login.give"),
    loginGiven: k("login.given"),
    loginEnd: k("login.end"),
    loginEnded: k("login.ended"),
    cpf: k("cloud.cpf"),
    cpfSave: k("cloud.cpf_save"),
    cpfSaved: k("cloud.cpf_saved"),
    psc: k("cloud.psc"),
    authorize: k("cloud.authorize"),
    authorizing: k("cloud.authorizing"),
    code: k("batch.code"),
    codeSend: k("batch.code_send"),
    codeSent: k("batch.code_sent"),
    confirmHeld: k("batch.confirm"),
    confirmedHeld: k("batch.confirmed"),
    notFiled: k("unknown.not_filed"),
    notFiledSaid: k("unknown.not_filed_said"),
    linkShow: k("extension.show"),
    linkCode: k("extension.code", { hour: "{hour}" }),
    linkEnd: k("extension.end"),
    linkEnded: k("extension.ended"),
    working: k("acts.working"),
    failed: k("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
}

function SystemCard({
  s,
  firmWays,
  testFirm,
  linked,
}: {
  s: QueueSystem;
  firmWays: string[];
  testFirm: boolean;
  linked: boolean;
}) {
  const w = words();
  const offered = (["browser", "extension", "hand"] as const).filter(
    (way) => way === "hand" || (firmWays.includes(way) && s.screen_ways.includes(way)),
  );
  const systemName =
    s.name ?? `${has(`filing.system.${s.system}`) ? k(`filing.system.${s.system}`) : s.system} do ${s.court}`;
  return (
    <Card>
      <CardTitle icon={<StackIcon size={22} aria-hidden />}>{systemName}</CardTitle>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(["ready", "building", "held", "none", "sending"] as const).map((n) => (
          <div key={n} className="flex flex-col">
            <dt className="text-text-secondary-dark text-xs">{k(`queue.${n}`)}</dt>
            <dd className="text-text-primary m-0 text-2xl font-bold">{s[n]}</dd>
          </div>
        ))}
      </dl>
      {testFirm ? null : (
        <>
          <p className="text-text-primary m-0 text-sm">
            {k("queue.way")}: <strong>{k(`queue.way.${s.my_way}`)}</strong>
          </p>
          <MyWay
            court={s.court}
            system={s.system}
            current={s.my_way === "test_court" ? "hand" : s.my_way}
            offered={offered}
            words={w}
          />
        </>
      )}
      {!testFirm && s.my_way === "browser" ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-text-primary m-0 text-base font-bold">{k("login.title")}</h3>
          <p className="text-text-secondary-dark m-0 text-sm">
            {s.login?.status === "connected"
              ? s.login.check === "verified" && s.login.checked_at
                ? k("login.verified", { day: shownDay(s.login.checked_at) })
                : k("login.checking")
              : s.login?.check === "refused" || s.login?.check === "blocked"
                ? k(`login.${s.login.check}`)
                : s.login?.status === "error" || s.login?.status === "expired"
                  ? k("login.refused")
                  : k("login.none")}
          </p>
          <CourtLogin court={s.court} system={s.system} connection={s.login?.connection ?? null} words={w} />
        </section>
      ) : null}
      {s.mine.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-text-primary m-0 text-base font-bold">{k("queue.mine")}</h3>
          {s.my_way === "hand" ? (
            <>
              <p className="text-text-secondary-dark m-0 text-sm">{k("queue.hand_line")}</p>
              <ul className="flex flex-col gap-1">
                {s.mine.map((m) => (
                  <li key={m.package}>
                    <Link className="text-primary text-sm font-semibold" href={`/casos/${m.case_id}#prazos`}>
                      {[k("queue.case", { number: m.case_number ?? "" }), m.client].filter(Boolean).join(" · ")}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : s.my_way === "test_court" ||
            (s.my_way === "browser" && s.login?.status === "connected") ||
            (s.my_way === "extension" && linked) ? (
            <Approve
              court={s.court}
              system={s.system}
              packages={s.mine.map((m) => ({
                id: m.package,
                label: [k("queue.case", { number: m.case_number ?? "" }), m.client].filter(Boolean).join(" · "),
              }))}
              words={w}
            />
          ) : s.my_way === "browser" ? (
            <p className="text-text-secondary-dark m-0 text-sm">{k("queue.login_first")}</p>
          ) : s.my_way === "extension" ? (
            <p className="text-text-secondary-dark m-0 text-sm">{k("queue.link_first")}</p>
          ) : (
            <p className="text-text-secondary-dark m-0 text-sm">{k("queue.way_not_ready")}</p>
          )}
        </section>
      ) : null}
    </Card>
  );
}

function Batch({ b }: { b: QueueBatch }) {
  const way = has(`queue.way.${b.way}`) ? k(`queue.way.${b.way}`) : b.way;
  const live = b.status === "approved" || b.status === "running" || b.status === "waiting";
  return (
    <li className="border-grey-100 flex flex-col gap-1 border-b py-3 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary text-sm font-semibold">
          {k("queue.batch", { lawyer: b.lawyer ?? "", way })}
        </span>
        <Chip tone={b.status === "done" ? "success" : b.status === "stopped" ? "neutral" : "info"}>
          {live && b.turn ? k(`queue.batch_turn.${b.turn}`) : k(`queue.batch_status.${b.status}`)}
        </Chip>
        <span className="text-text-muted text-xs">{shownDay(b.approved_at)}</span>
      </span>
      <span className="text-text-secondary-dark text-sm">
        {k("queue.batch_filed", { filed: b.filed, count: b.count })}
      </span>
      {b.status === "stopped" && b.stopped_reason && has(`batch.reason.${b.stopped_reason}`) ? (
        <span className="text-text-secondary-dark text-sm">{k(`batch.reason.${b.stopped_reason}`)}</span>
      ) : null}
      {b.waiting_for === "code" ? (
        b.mine ? (
          <div className="flex flex-col gap-2">
            <span className="text-text-primary text-sm">{k(`batch.code_asked_${b.code_kind ?? "app"}`)}</span>
            <BatchCode batch={b.id} words={words()} />
          </div>
        ) : (
          <span className="text-text-secondary-dark text-sm">{k("batch.code_waits")}</span>
        )
      ) : null}
      {b.held.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {b.held.map((h) => (
            <li key={h.id} className="flex flex-col gap-1">
              <span className="text-text-primary text-sm">{k("batch.held", { number: h.case_number ?? "" })}</span>
              {h.summary_file ? (
                <a
                  className="text-primary text-sm font-semibold"
                  href={`/api/arquivos/${h.summary_file}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {k("batch.summary")}
                </a>
              ) : null}
              {b.mine ? <ConfirmHeld submission={h.id} words={words()} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {live && b.mine ? <StopBatch batch={b.id} words={words()} /> : null}
    </li>
  );
}

function Unknown({ u }: { u: QueueUnknown }) {
  return (
    <li className="border-grey-100 flex flex-col gap-1 border-b py-3 last:border-b-0">
      <Link className="text-primary text-sm font-semibold" href={`/casos/${u.case_id}#prazos`}>
        {[k("queue.case", { number: u.case_number ?? "" }), u.court].join(" · ")}
      </Link>
      <span className="text-text-secondary-dark text-sm">{k("unknown.line")}</span>
      {u.mine ? <NotFiled submission={u.id} words={words()} /> : null}
    </li>
  );
}

export default async function FilingQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const said =
    typeof params.assinatura === "string" && /^[a-z_]{2,40}$/u.test(params.assinatura) ? params.assinatura : null;
  const header = <PageHeader title={k("queue.title")} hint={k("queue.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFilingQueue(claims).catch(() => null);
  const q = read?.queue;
  if (!read || !read.viewer.ok || !q) {
    return (
      <>
        {header}
        <CardFailed what={k("queue.title")} />
      </>
    );
  }
  return (
    <>
      {header}
      {q.test_firm ? <Notice tone="info">{k("queue.test_firm")}</Notice> : null}
      {q.systems.length === 0 ? (
        <Card>
          <EmptyState icon={<StackIcon size={32} />} title={k("queue.empty_title")} line={k("queue.empty_line")} />
        </Card>
      ) : (
        q.systems.map((s) => (
          <SystemCard
            key={`${s.court}:${s.system}`}
            s={s}
            firmWays={q.firm_ways}
            testFirm={q.test_firm}
            linked={q.extension !== null}
          />
        ))
      )}
      {!q.test_firm && q.systems.some((s) => s.signed) ? (
        <Card id="assinatura">
          <CardTitle hint={k("cloud.hint")}>{k("cloud.title")}</CardTitle>
          {said ? (
            <Notice tone={said === "ok" ? "success" : "warning"}>
              {said === "ok" ? k("cloud.authorized") : refusal(said)}
            </Notice>
          ) : null}
          <p className="text-text-secondary-dark m-0 text-sm">
            {q.cloud?.status === "connected" && q.cloud.expires_at
              ? k("cloud.live", { provider: q.cloud.provider, day: shownDay(q.cloud.expires_at) })
              : q.my_cpf
                ? k("cloud.none_with_cpf", { cpf: q.my_cpf })
                : k("cloud.none")}
          </p>
          {q.cloud?.status === "connected" ? null : (
            <CloudSignature hasCpf={q.my_cpf !== null} pscs={q.pscs} words={words()} />
          )}
        </Card>
      ) : null}
      {!q.test_firm &&
      q.firm_ways.includes("extension") &&
      q.systems.some((s) => s.screen_ways.includes("extension")) ? (
        <Card id="extensao">
          <CardTitle hint={k("extension.hint")}>{k("extension.title")}</CardTitle>
          {q.extension ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {k("extension.linked", { day: shownDay(q.extension.linked_at), version: q.extension.version ?? "" })}
            </p>
          ) : (
            <>
              <p className="text-text-secondary-dark m-0 text-sm">{k("extension.none")}</p>
              <a className="text-primary text-sm font-semibold" href="/extensao/onejur-extensao.zip" download>
                {k("extension.download")}
              </a>
            </>
          )}
          <ExtensionLink link={q.extension?.link ?? null} words={words()} />
        </Card>
      ) : null}
      {q.batches.length > 0 ? (
        <Card>
          <CardTitle icon={<StackIcon size={22} aria-hidden />}>{k("queue.batches")}</CardTitle>
          <ul className="flex flex-col">
            {q.batches.map((b) => (
              <Batch key={b.id} b={b} />
            ))}
          </ul>
        </Card>
      ) : null}
      {q.unknown.length > 0 ? (
        <Card>
          <CardTitle hint={k("unknown.hint")}>{k("unknown.title")}</CardTitle>
          <ul className="flex flex-col">
            {q.unknown.map((u) => (
              <Unknown key={u.id} u={u} />
            ))}
          </ul>
        </Card>
      ) : null}
      {q.can_decide && !q.test_firm ? (
        <Card>
          <CardTitle hint={k("ways.hint")}>{k("ways.title")}</CardTitle>
          <FirmWays chosen={q.firm_ways} words={words()} />
        </Card>
      ) : null}
      <LiveTopics topics={["protocolo"]} />
    </>
  );
}
