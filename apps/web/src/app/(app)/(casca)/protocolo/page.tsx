// The firm's filing queue (parity TB-084, TB-087, TB-089; docs/PLANO.md F6, /protocolo): each court's system with its
// lawsuits planned there in six numbers (ready, being built, held, with no package, in a batch, the receipt to come),
// the planned lawsuits that wait for the platform to know their system, the reader's way there (said as not chosen
// until they choose it), and the ready packages they sign, sent to the court as one batch by their way after a dialog;
// the batches in course, whose turn it is (the reader's, or the colleague's they name), and those that stopped. A test
// firm's filings go to the test court, never a real court's screen. Who decides for the firm says the ways its lawyers
// may file by. What the latest act came to is said above the cards, with its hour, while the person is on the page.
import { StackIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  readFilingQueue,
  tribunaisHas as has,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type QueueBatch,
  type FilingTerm,
  type QueueSystem,
  type QueueUnknown,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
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
  QueueOutcomeProvider,
  StopBatch,
} from "./queue-acts.tsx";
import { cloudLineOf, extensionLineOf, loginLineOf, queueWords } from "./queue-words.ts";

export const metadata = { title: t("queue.title") };

const k = (key: string, values?: Record<string, string | number>) => t(key as TribunaisKey, values);
const words = queueWords;

function SystemCard({
  s,
  firmWays,
  term,
  testFirm,
  linked,
}: {
  s: QueueSystem;
  firmWays: string[];
  /** The lawyer's filing term in force, for the way chosen here. */
  term: FilingTerm | null;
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
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(["ready", "building", "held", "none", "sending", "receipt"] as const).map((n) => (
          <div key={n} className="flex flex-col">
            <dt className="text-text-secondary-dark text-xs">{k(`queue.${n}`)}</dt>
            <dd className="text-text-primary m-0 text-2xl font-bold">{s[n]}</dd>
          </div>
        ))}
      </dl>
      {testFirm ? null : s.my_way === "mni" ? (
        <>
          <p className="text-text-primary m-0 text-sm">
            {k("queue.way")}: <strong>{k("queue.way.mni")}</strong>
          </p>
          <p className="text-text-secondary-dark m-0 text-sm">{k("queue.mni_line")}</p>
        </>
      ) : s.chosen || offered.length < 2 ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-text-primary m-0 text-sm">
            {k("queue.way")}: <strong>{k(`queue.way.${s.my_way}`)}</strong>
          </p>
          {offered.length > 1 ? (
            <MyWay
              court={s.court}
              system={s.system}
              current={s.my_way === "test_court" ? "hand" : s.my_way}
              offered={offered}
              term={term}
              words={w}
              chosen
            />
          ) : s.my_way === "test_court" ? null : (
            // Why the way cannot change here: the system not filed on its screen yet, or the firm keeping the hand.
            <p className="text-text-secondary-dark m-0 text-sm">
              {s.screen_ways.length === 0 ? (
                k("queue.way_only_hand_system")
              ) : (
                <>
                  {k("queue.way_only_hand_firm")}{" "}
                  <Link className="text-primary font-semibold" href="/settings/atuacao">
                    {k("queue.way_only_hand_firm_go")}
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
      ) : (
        <Notice tone="warning">
          <span className="flex flex-col items-start gap-2">
            <span>
              {s.mine.length === 0
                ? k("queue.way_unchosen")
                : s.mine.length === 1
                  ? k("queue.way_could_one")
                  : k("queue.way_could_many", { count: s.mine.length })}
            </span>
            <MyWay
              court={s.court}
              system={s.system}
              current="hand"
              offered={offered}
              term={term}
              words={w}
              chosen={false}
            />
          </span>
        </Notice>
      )}
      {!testFirm && s.screen_reading && s.screen_ways.length > 0 ? (
        <p className="text-text-secondary-dark m-0 text-sm">{k("queue.way_rules_unread")}</p>
      ) : null}
      {!testFirm && s.my_way === "browser" ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-text-primary m-0 text-base font-bold">{k("login.title")}</h3>
          <p className="text-text-secondary-dark m-0 text-sm">{loginLineOf(s.login)}</p>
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
                    <Link className="text-primary text-sm font-semibold" href={`/casos/${m.case_id}#protocolo`}>
                      {[k("queue.case", { number: m.case_number ?? "" }), m.client].filter(Boolean).join(" · ")}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : s.my_way === "test_court" ||
            s.my_way === "mni" ||
            (s.my_way === "browser" && s.login?.status === "connected") ||
            (s.my_way === "extension" && linked) ? (
            <Approve
              court={s.court}
              system={s.system}
              packages={s.mine.map((m) => ({
                id: m.package,
                label: [k("queue.case", { number: m.case_number ?? "" }), m.client].filter(Boolean).join(" · "),
              }))}
              learning={s.learning}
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
          {live && b.turn === "lawyer" && !b.mine
            ? b.lawyer
              ? k("queue.batch_turn_of", { lawyer: b.lawyer })
              : k("queue.batch_turn_other")
            : live && b.turn
              ? k(`queue.batch_turn.${b.turn}`)
              : k(`queue.batch_status.${b.status}`)}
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
      <Link className="text-primary text-sm font-semibold" href={`/casos/${u.case_id}#protocolo`}>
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
      <QueueOutcomeProvider words={words()}>
        {q.test_firm ? <Notice tone="info">{k("queue.test_firm")}</Notice> : null}
        {q.unplaced > 0 ? (
          <Notice tone="info">
            {q.unplaced === 1 ? k("queue.unplaced_one") : k("queue.unplaced_many", { count: q.unplaced })}
          </Notice>
        ) : null}
        {q.systems.length === 0 ? (
          <Card>
            <EmptyState
              illustration="tribunal"
              title={k("queue.empty_title")}
              line={k("queue.empty_line")}
              action={
                q.test_firm ? undefined : (
                  <ButtonLink href="/settings/atuacao#protocolo" variant="outline" size="sm">
                    {k("queue.empty_go")}
                  </ButtonLink>
                )
              }
            />
          </Card>
        ) : (
          q.systems.map((s) => (
            <SystemCard
              key={`${s.court}:${s.system}`}
              s={s}
              firmWays={q.firm_ways}
              term={q.terms.lawyer}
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
            <p className="text-text-secondary-dark m-0 text-sm">{cloudLineOf(q.cloud, q.my_cpf)}</p>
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
              <p className="text-text-secondary-dark m-0 text-sm">{extensionLineOf(q.extension)}</p>
            ) : (
              <>
                <p className="text-text-secondary-dark m-0 text-sm">{extensionLineOf(null)}</p>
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
            <FirmWays chosen={q.firm_ways} term={q.terms.firm} words={words()} />
          </Card>
        ) : null}
      </QueueOutcomeProvider>
      <LiveTopics topics={["protocolo"]} />
    </>
  );
}
