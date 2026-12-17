// A person's page (parity CA-096; docs/PLANO.md 4.3: one read): who they are to the firm and since when, their record
// with what OneJur read of a document marked per field, their cases with whom each is with, the documents they sent
// and the papers issued for them; and "Abrir um caso para esta pessoa", at the foot of the cases, which asks only what
// is new in a panel at the side. A firm with no area reads where the areas are said. The request for the person's data
// (LGPD) is a card of its own, whose file is asked in place so a refusal is said on the card. The conversations join
// with the attendance (F4).
import {
  AddressBookIcon,
  BriefcaseIcon,
  ChatsCircleIcon,
  FilesIcon,
  ShieldCheckIcon,
  SignatureIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  casesCpf as cpf,
  casesDay as day,
  casesHas,
  casesPhone as phone,
  casesRefusals,
  casesWords as t,
  readPerson,
  type CasosKey,
  type PersonCase,
  type PersonDocument,
  type PersonRecord,
} from "../../../../../domains/casos/index.ts";
import { atendimentoPhone as waPhone } from "../../../../../domains/atendimento/index.ts";
import { clientOverdueWords } from "../../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { initials } from "../../../../../ui/avatar.tsx";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { TINT, type Tone } from "../../../../../ui/tone.ts";
import { say } from "../../../../../ui/words.ts";
import { managesFirm, NoAreaLine } from "../../casos/no-area.tsx";
import { erasePersonAction } from "../actions.ts";
import { STAGE_TONE } from "../stage.ts";
import { ExportData } from "./export-data.tsx";
import { MarketingAct } from "./marketing.tsx";
import { OpenFor } from "./open-for.tsx";

export const metadata = { title: say("frame.menu.pessoas") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const OPEN_SECONDS = 600;
const HOLDER_TONE: Record<string, Tone> = {
  client: "info",
  firm: "warning",
  platform: "primary",
  court: "neutral",
  closed: "neutral",
};
const DOC_TONE: Record<string, Tone> = {
  checking: "primary",
  to_decide: "warning",
  accepted: "success",
  refused: "neutral",
  failed: "warning",
};

/** The lines of the record that have a value; a missing value hides its line. */
function fieldsOf(person: PersonRecord): { key: string; label: string; value: string; read: boolean }[] {
  const address = [
    [person.street, person.address_number].filter(Boolean).join(", "),
    person.complement,
    person.district,
    [person.city, person.uf].filter(Boolean).join("/"),
    person.postal_code ? `CEP ${person.postal_code.replace(/^(\d{5})(\d{3})$/u, "$1-$2")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const lines: { key: string; value: string | null; read: boolean }[] = [
    { key: "cpf", value: person.cpf ? cpf(person.cpf) : null, read: Boolean(person.read.cpf) },
    {
      key: "birth_date",
      value: person.birth_date ? day(person.birth_date) : null,
      read: Boolean(person.read.birth_date),
    },
    { key: "nationality", value: person.nationality, read: Boolean(person.read.nationality) },
    { key: "marital_status", value: person.marital_status, read: false },
    { key: "profession", value: person.profession, read: false },
    { key: "phone", value: person.phone ? phone(person.phone) : null, read: false },
    { key: "email", value: person.email, read: false },
    {
      key: "address",
      value: address || null,
      read: ["street", "postal_code", "city"].some((field) => Boolean(person.read[field])),
    },
  ];
  return lines
    .filter((line): line is { key: string; value: string; read: boolean } => Boolean(line.value))
    .map((line) => ({ ...line, label: t(`person.field.${line.key}` as CasosKey) }));
}

function holderOf(row: PersonCase): { word: string; tone: Tone } {
  if (row.stage === "closed" || row.stage === "refused") return { word: t(`stage.${row.stage}`), tone: "neutral" };
  if (!row.holder) return { word: t("cases.updating"), tone: "primary" };
  return { word: t(`holder.${row.holder}`), tone: HOLDER_TONE[row.holder] ?? "neutral" };
}

/** Why the case is with whom it is, in the words of the case's top; a code with no words hides its line. */
function whyOf(row: PersonCase): string | null {
  if (!row.why || row.stage === "closed" || row.stage === "refused") return null;
  const key = `line.${row.why.replace(/^wait:/u, "")}`;
  return casesHas(key) ? t(key as CasosKey) : null;
}

async function openUrl(doc: PersonDocument): Promise<string | null> {
  if (doc.file.state !== "stored") return null;
  const signed = await objectStore(doc.file.bucket)
    .signDownload(doc.file.path, OPEN_SECONDS, doc.file.name)
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const saved = (await searchParams).cadastro;
  if (!UUID.test(id)) notFound();
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPerson(claims, id).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        <PageHeader title={t("people.title")} />
        <CardFailed what={t("person.what")} />
      </>
    );
  }
  if (!read.page) notFound();
  const { person, cases, documents, papers, conversations } = read.page;
  const openCase = cases.some((kase) => kase.stage !== "closed" && kase.stage !== "refused");
  const fields = fieldsOf(person);
  const urls = await Promise.all(documents.map(openUrl));
  const choices = read.choices.map((c) => ({ value: c.area_id, label: c.name }));
  const stage = t(`people.stage.${person.funnel_stage}`);

  return (
    <>
      <nav className="text-sm">
        <Link href="/pessoas" className="text-text-secondary-dark">
          {t("person.back")}
        </Link>
      </nav>
      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden
          className={cn(
            "text-text-primary inline-flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-bold",
            TINT[STAGE_TONE[person.funnel_stage]],
          )}
        >
          {initials(person.full_name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <PageHeader title={person.full_name} aside={<LiveLine words={liveWords()} />} />
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <Chip tone={STAGE_TONE[person.funnel_stage]}>{stage}</Chip>
            <span className="text-text-muted">{t("person.since", { day: day(person.funnel_since) })}</span>
          </span>
          {person.overdue ? <Overdue overdue={person.overdue} /> : null}
        </div>
      </div>
      {saved === "existente" ? <Notice tone="info">{t("person.known")}</Notice> : null}
      {saved === "novo" ? <Notice tone="success">{t("person.saved")}</Notice> : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card>
          <CardTitle icon={<AddressBookIcon size={22} aria-hidden />} hint={t("person.data_hint")}>
            {t("person.data")}
          </CardTitle>
          {fields.length === 0 ? (
            <p className="text-text-secondary-dark m-0 text-sm">{t("person.data_none")}</p>
          ) : (
            <dl className="m-0 flex flex-col gap-3">
              {fields.map((field) => (
                <div key={field.key} className="flex flex-col gap-0.5">
                  <dt className="text-text-muted text-xs">{field.label}</dt>
                  <dd className="text-text-primary m-0 flex flex-wrap items-center gap-2 text-sm">
                    {field.value}
                    {field.read ? <Chip tone="neutral">{t("person.read_mark")}</Chip> : null}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {person.erased_at ? null : (
            <div className="border-grey-100 flex flex-col gap-1.5 border-t pt-3">
              <span className="text-text-muted text-xs">{t("person.marketing")}</span>
              {person.marketing_off ? (
                <>
                  <p className="text-text-primary m-0 text-sm">
                    {t("person.marketing_off", {
                      day: day(person.marketing_off.at),
                      how: t(`person.marketing_said.${person.marketing_off.how}` as CasosKey),
                    })}
                    {person.marketing_off.by
                      ? ` ${t("person.marketing_off_by", { name: person.marketing_off.by })}`
                      : ""}
                  </p>
                  <p className="text-text-muted m-0 text-xs">{t("person.marketing_notices")}</p>
                </>
              ) : (
                <p className="text-text-primary m-0 text-sm">{t("person.marketing_on")}</p>
              )}
              {person.broadcast ? (
                <p className="text-text-secondary-dark m-0 text-xs">
                  {person.broadcast.revoked_at
                    ? t("person.broadcast_stopped", { day: day(person.broadcast.revoked_at) })
                    : person.broadcast.answer === "yes"
                      ? t("person.broadcast_yes", { day: day(person.broadcast.at) })
                      : t("person.broadcast_no", { day: day(person.broadcast.at) })}
                </p>
              ) : null}
              <MarketingAct
                person={person.id}
                off={Boolean(person.marketing_off)}
                words={{
                  register: t("person.marketing_register"),
                  how: t("person.marketing_how"),
                  options: (["phone", "message", "in_person"] as const).map((value) => ({
                    value,
                    label: t(`person.marketing_how.${value}`),
                  })),
                  confirm: t("person.marketing_confirm"),
                  back: t("person.marketing_back"),
                  again: t("person.marketing_again"),
                  errors: casesRefusals(["how_required", "person_not_found"]),
                  failed: t("error.failed"),
                }}
              />
            </div>
          )}
        </Card>
        <Card>
          <CardTitle icon={<BriefcaseIcon size={22} aria-hidden />}>{t("person.cases")}</CardTitle>
          {cases.length === 0 ? (
            <EmptyState icon={<BriefcaseIcon size={28} />} title={t("person.cases_none")} />
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {cases.map((row) => {
                const holder = holderOf(row);
                const why = whyOf(row);
                return (
                  <li
                    key={row.id}
                    className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t py-3 first:border-t-0 first:pt-0"
                  >
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <Link href={`/casos/${row.id}`} className="text-text-primary font-semibold">
                        {t("person.case_line", { number: row.number })}
                      </Link>
                      <span className="text-text-muted text-xs">
                        {[row.area, day(row.opened_at)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Chip tone={holder.tone}>{holder.word}</Chip>
                        {row.stagnant ? <Chip tone="warning">{t("cases.stagnant")}</Chip> : null}
                      </span>
                      {why ? <span className="text-text-secondary-dark text-xs">{why}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {choices.length > 0 ? (
            <OpenFor
              person={person.id}
              name={person.full_name}
              choices={choices}
              words={{
                add: t("person.open_add"),
                title: t("person.open_case"),
                lead: t("person.open_lead"),
                area: t("person.open_area"),
                choose: t("person.open_choose"),
                note: t("person.open_note"),
                send: t("person.open_send"),
                sending: t("person.open_sending"),
                close: say("drawer.close"),
                errors: casesRefusals(["area_not_found", "module_not_given", "person_not_found", "note_too_long"]),
                failed: t("error.failed"),
              }}
            />
          ) : person.erased_at ? null : (
            <div className="border-grey-100 border-t pt-3">
              <NoAreaLine manages={managesFirm(read.viewer.role)} />
            </div>
          )}
        </Card>
      </div>
      <Card>
        <CardTitle icon={<FilesIcon size={22} aria-hidden />}>{t("person.documents")}</CardTitle>
        {documents.length === 0 ? (
          <EmptyState icon={<FilesIcon size={28} />} title={t("person.documents_none")} />
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {documents.map((doc, i) => (
              <li
                key={doc.id}
                className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t py-3 first:border-t-0 first:pt-0"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-text-primary text-sm font-semibold">{doc.name}</span>
                  <span className="text-text-muted text-xs">
                    <Link href={`/casos/${doc.case}`} className="text-text-muted">
                      {t("person.doc_of", { number: doc.number, day: day(doc.sent_at) })}
                    </Link>
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-3">
                  <Chip tone={DOC_TONE[doc.state] ?? "neutral"}>{t(`person.doc.${doc.state}` as CasosKey)}</Chip>
                  {urls[i] ? (
                    <a
                      href={urls[i]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-dark text-sm font-semibold underline underline-offset-4"
                    >
                      {t("person.open_file")}
                    </a>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {papers.length > 0 ? (
        <Card>
          <CardTitle icon={<SignatureIcon size={22} aria-hidden />}>{t("person.papers")}</CardTitle>
          <ul className="m-0 flex list-none flex-col p-0">
            {papers.map((paper) => (
              <li
                key={paper.id}
                className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t py-3 first:border-t-0 first:pt-0"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-text-primary text-sm font-semibold">
                    {t(`person.paper.${paper.kind}` as CasosKey)}
                  </span>
                  <Link href={`/casos/${paper.case}`} className="text-text-muted text-xs">
                    {t("person.paper_of", { number: paper.number })}
                  </Link>
                </span>
                <Chip tone={paper.signed ? "success" : paper.state === "cancelled" ? "neutral" : "primary"}>
                  {paper.signed ? t("case.sign.state.signed") : t(`case.papers.state.${paper.state}` as CasosKey)}
                </Chip>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {person.data_decides ? (
        <Card>
          <CardTitle icon={<ShieldCheckIcon size={22} aria-hidden />} hint={t("person.lgpd_hint")}>
            {t("person.data_title")}
          </CardTitle>
          {person.erased_at ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {t("person.data_erased", { day: day(person.erased_at) })}
            </p>
          ) : (
            <span className="flex flex-col gap-2">
              <span className="flex flex-wrap gap-2">
                <ExportData
                  person={person.id}
                  words={{
                    export: t("person.data_export"),
                    exporting: t("person.data_exporting"),
                    failed: t("person.data_export_failed"),
                  }}
                />
                {openCase ? null : (
                  <ConfirmButton
                    variant="text"
                    act={{
                      key: "erase",
                      label: t("person.data_erase"),
                      title: t("person.data_erase_title", { name: person.full_name }),
                      line: t("person.data_erase_line"),
                      run: erasePersonAction.bind(null, person.id),
                    }}
                    words={{
                      back: t("person.marketing_back"),
                      confirm: t("person.data_erase"),
                      save: t("person.data_erase"),
                      working: t("person.data_working"),
                      failed: t("error.failed"),
                      errors: casesRefusals(["person_has_open_case", "person_erased"]),
                    }}
                  />
                )}
              </span>
              {openCase ? <span className="text-text-muted text-sm">{t("person.data_open_case")}</span> : null}
            </span>
          )}
        </Card>
      ) : null}
      {conversations.length > 0 ? (
        <Card>
          <CardTitle icon={<ChatsCircleIcon size={22} aria-hidden />}>{t("person.conversations")}</CardTitle>
          <ul className="m-0 flex list-none flex-col p-0">
            {conversations.map((conversation) => (
              <li
                key={conversation.id}
                className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t py-3 first:border-t-0 first:pt-0"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <Link href={`/atendimento?c=${conversation.id}`} className="text-primary text-sm font-semibold">
                    {waPhone(conversation.wa_id)}
                  </Link>
                  <span className="text-text-secondary-dark truncate text-sm">{conversation.preview ?? ""}</span>
                </span>
                <span className="text-text-muted text-xs">
                  {conversation.last_at ? t("person.conversation_last", { day: day(conversation.last_at) }) : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <LiveTopics topics={["pessoas", "casos", "documentos", "conversas"]} />
    </>
  );
}

/** "Inadimplente" (FI-082): the day the bill fell due, never the value; the way to the books to who reads them. */
function Overdue({ overdue }: { overdue: { since: string; books: boolean } }) {
  const words = clientOverdueWords(day(overdue.since));
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <Chip tone="warning">{words.chip}</Chip>
      {words.hint ? <span className="text-text-secondary-dark">{words.hint}</span> : null}
      {overdue.books ? (
        <Link href="/financeiro/contas" className="text-primary font-semibold">
          {words.toBooks}
        </Link>
      ) : null}
    </span>
  );
}
