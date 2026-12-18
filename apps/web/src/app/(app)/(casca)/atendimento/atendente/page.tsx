// The Atendente page (docs/PLANO.md F4; parity AT-057, AT-025, AT-028): who answers the firm's WhatsApp, on which
// number, how many areas it serves and how many colleagues it refers to, and what still holds OneJur from new contacts
// (how the firm works not said, its profile not approved), each with its step; in tabs in the address (?aba=), its
// profile (the name it presents itself by, with how it will say it, and the firm's profile in force, how OneJur talks
// with the clients, changed in place by who manages the firm account) and the areas with the colleagues outside the firm,
// each with the areas OneJur refers them in and how many referrals they had, and the latest referrals, or the people
// referred in a month when the Funil's line opens it (`?indicadas=yyyy-mm`, D37 and MK-080: the cut said in a chip, one
// click away). Who manages the firm or a sócio changes it; the others read it. The page follows the database (the mark
// conversas).
import {
  CalendarCheckIcon,
  ChatCircleTextIcon,
  ChatTextIcon,
  DeviceMobileIcon,
  DotsThreeIcon,
  HandshakeIcon,
  IdentificationCardIcon,
  RobotIcon,
  UserSoundIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { formatOab, formatPhoneBr } from "@onejur/fields";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  assistantWho,
  atendimentoPhone as phone,
  atendimentoRefusals,
  atendimentoWhen as when,
  atendimentoWords as t,
  readAttendant,
  readFirmMessages,
  type ReferralsMonth,
  readMeetingHours,
  readTestCases,
  type FirmMessage,
  type FirmMessagesView,
  type MeetingHoursView,
} from "../../../../../domains/atendimento/index.ts";
import { readFirmAutonomy } from "../../../../../domains/ia/index.ts";
import { monthName } from "../../../../../domains/marketing/index.ts";
import {
  identityWords as it,
  readFirmPersonality,
  readSetupFacts,
  type PersonalityVersion,
  type SetupFacts,
} from "../../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { Decision } from "../../settings/autonomia/autonomy-parts.tsx";
import { profileWords } from "../../configurar/setup-words.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { IntoView } from "../../../../../ui/into-view.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { shownDay } from "../../../../../ui/time.ts";
import { removeColleagueAction } from "./actions.ts";
import { AttendantName, ColleagueForm } from "./attendant-island.tsx";
import { HoursEditor } from "./hours-island.tsx";
import { ProfileChange } from "./profile-change.tsx";
import { FirmWords } from "./words-island.tsx";
import { TestPhone } from "./test-phone.tsx";

const MOMENTS = ["primeiro_contato", "caso_aberto", "duvidas"] as const;

/** The platform's text of a message, its values shown in braces where the assistant puts them. */
function platformText(key: FirmMessage["key"], firm: string, attendant: string | null): string {
  const braces = (names: string[]) => Object.fromEntries(names.map((name) => [name, `{${name}}`]));
  switch (key) {
    case "greeting":
      return t("turn.greeting", { who: assistantWho(firm, attendant) });
    case "called_person":
      return t("turn.team");
    case "colleague_referral":
      return t("turn.referral", braces(["area", "name", "oab", "city", "contact"]));
    case "case_opened":
      return t("turn.opened");
    case "link_steps":
      return t("turn.link");
    default:
      return t("triage.not_now");
  }
}

/** The Mensagens tab (parity AT-026): its own read, loaded when the tab opens. */
function Messages({
  view,
  firm,
  attendant,
}: {
  view: FirmMessagesView | null;
  firm: string;
  attendant: string | null;
}) {
  if (!view) return <CardFailed what={t("words.what")} />;
  const errors = atendimentoRefusals([
    "message_unknown",
    "message_length",
    "message_dash",
    "message_exclamation",
    "message_promise",
    "message_value_missing",
    "message_value_unknown",
  ]);
  const words = {
    write: t("words.write"),
    cancel: t("words.cancel"),
    label: t("words.label"),
    save: t("words.save"),
    back: t("words.back"),
    saved: t("words.saved"),
    backed: t("words.backed"),
    failed: t("error.failed"),
  };
  return (
    <>
      {MOMENTS.map((moment) => {
        const messages = view.messages.filter((message) => message.moment === moment);
        if (messages.length === 0) return null;
        return (
          <Card key={moment}>
            <CardTitle icon={<ChatTextIcon size={22} aria-hidden />} hint={t("words.hint")}>
              {t(`words.moment.${moment}`)}
            </CardTitle>
            <ul className="m-0 flex list-none flex-col p-0">
              {messages.map((message) => {
                const values = message.allowed.map((name) => `{${name}}`).join(", ");
                const hint = [
                  values ? t("words.values", { values }) : null,
                  message.required.length > 0
                    ? t("words.values_required", { values: message.required.map((name) => `{${name}}`).join(", ") })
                    : null,
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <li
                    key={message.key}
                    className="border-grey-100 flex flex-col gap-2 border-t py-4 first:border-t-0 first:pt-0"
                  >
                    <span className="text-text-primary text-sm font-semibold">{t(`words.key.${message.key}`)}</span>
                    <span className="text-text-secondary-dark text-sm">
                      {t("words.platform", { text: platformText(message.key, firm, attendant) })}
                    </span>
                    {message.firm?.body ? (
                      <span className="text-text-muted text-xs">
                        {t("words.firm", {
                          version: message.firm.version,
                          by: message.firm.by ?? t("words.firm_someone"),
                          day: when(message.firm.at),
                        })}
                      </span>
                    ) : null}
                    {view.manages ? (
                      <FirmWords
                        messageKey={message.key}
                        current={message.firm?.body ?? null}
                        example={
                          message.key === "greeting"
                            ? t("turn.greeting", { who: "{who}" })
                            : platformText(message.key, firm, attendant)
                        }
                        maxLength={message.max_len}
                        hint={hint}
                        words={words}
                        errors={errors}
                      />
                    ) : message.firm?.body ? (
                      <p className="text-text-primary m-0 text-sm whitespace-pre-line">{message.firm.body}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </>
  );
}

/** The decisions of the conversation (AT-021), the ones the Atendente page shows. */
const ALONE = ["reply_client", "open_case_from_chat", "send_client_link"];

const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** The Horários tab (parity AT-032, AT-057): its own read, loaded when the tab opens. */
async function Hours({ view }: { view: MeetingHoursView | null }) {
  if (!view) return <CardFailed what={t("hours.what")} />;
  const errors = atendimentoRefusals([
    "meeting_hours_invalid",
    "meeting_hours_overlap",
    "video_link_invalid",
    "lawyer_not_found",
  ]);
  const words = {
    minutes: t("hours.minutes"),
    gap: t("hours.gap"),
    no_gap: t("hours.no_gap"),
    mode: t("hours.mode"),
    mode_call: t("hours.mode.call"),
    mode_video: t("hours.mode.video"),
    mode_office: t("hours.mode.office"),
    link: t("hours.link"),
    link_hint: t("hours.link_hint"),
    spans: t("hours.spans"),
    no_spans: t("hours.no_spans"),
    day: t("hours.day"),
    from: t("hours.from"),
    until: t("hours.until"),
    remove: t("hours.remove"),
    add: t("hours.add"),
    add_none: t("hours.add_none"),
    span: t("hours.span", { n: "{n}" }),
    short: t("hours.short", { minutes: "{minutes}" }),
    save: t("attendant.save"),
    saving: t("attendant.saving"),
    saved: t("hours.saved"),
    saved_none: t("hours.saved_none"),
    failed: t("error.failed"),
  };
  if (view.lawyers.length === 0) {
    return (
      <Card>
        <EmptyState
          illustration="prazos"
          title={t("hours.empty_title")}
          line={t("hours.empty_line")}
          action={
            view.manages ? (
              <ButtonLink href="/equipe/convidar" variant="outline" size="sm">
                {t("hours.invite")}
              </ButtonLink>
            ) : null
          }
        />
      </Card>
    );
  }
  return (
    <>
      {view.lawyers.map((lawyer) => (
        <Card key={lawyer.user_id}>
          <CardTitle icon={<CalendarCheckIcon size={22} aria-hidden />} hint={t("hours.hint")}>
            {lawyer.name || t("hours.unnamed")}
          </CardTitle>
          <p className="text-text-secondary-dark m-0 text-sm">
            {lawyer.hours.length === 0
              ? t("hours.none")
              : t("hours.summary", {
                  minutes: lawyer.minutes,
                  mode: t(`hours.mode.${lawyer.mode}`),
                  spans: lawyer.hours.map((span) => `${DAYS[span.dia] ?? ""} ${span.de} a ${span.ate}`).join(" · "),
                })}
          </p>
          {lawyer.user_id === view.me || view.manages ? (
            <HoursEditor lawyer={lawyer} days={DAYS} words={words} errors={errors} />
          ) : (
            <p className="text-text-muted m-0 text-sm">{t("hours.own_only")}</p>
          )}
        </Card>
      ))}
    </>
  );
}

export const metadata = { title: t("attendant.title") };

const TABS = ["perfil", "areas", "mensagens", "sozinho", "horarios", "teste"] as const;
type Tab = (typeof TABS)[number];

/** A month as the Funil's line says it (`?indicadas=2026-12`). */
const REFERRED_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;

/**
 * The people referred to a colleague in a month (D37, MK-080), the list the Funil's line opens: the same count, the cut
 * said in a chip that takes it away, one line per person with each referral of the month.
 */
function ReferredMonth({ month, list }: { month: string; list: ReferralsMonth | null }) {
  const name = monthName(month);
  return (
    <Card id="indicacoes" className="scroll-mt-24">
      <CardTitle icon={<HandshakeIcon size={22} aria-hidden />}>{t("attendant.referred_title")}</CardTitle>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-text-secondary-dark text-sm">{t("attendant.referred_cut")}</span>
        <Link
          href="/atendimento/atendente?aba=areas#indicacoes"
          aria-label={t("attendant.referred_remove", { month: name })}
          className="bg-grey-50 text-text-primary hover:bg-grey-100 inline-flex h-9 items-center gap-1.5 rounded-full pr-2.5 pl-3 text-xs font-semibold no-underline"
        >
          {name}
          <XIcon size={12} aria-hidden />
        </Link>
      </div>
      {!list ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("attendant.referred_failed")}</p>
      ) : list.people === 0 ? (
        <EmptyState
          illustration="conversas"
          layout="row"
          title={t("attendant.referred_none", { month: name })}
          line={t("attendant.referred_none_line")}
        />
      ) : (
        <>
          <p className="text-text-primary m-0 text-sm font-semibold">
            {list.people === 1 ? t("attendant.referred_one") : t("attendant.referred_many", { count: list.people })}
            {list.items.length < list.people
              ? ` · ${t("attendant.referred_newest", { shown: list.items.length, count: list.people })}`
              : ""}
          </p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {list.items.map((person) => (
              <li key={person.conversation} className="flex flex-wrap gap-x-3 text-sm">
                <Link href={`/atendimento?c=${person.conversation}`} className="text-primary font-semibold">
                  {person.contact}
                </Link>
                <span className="text-text-secondary-dark">
                  {person.lines
                    .map((line) => t("attendant.referral_line", { area: line.area, colleague: line.colleague }))
                    .join(" · ")}
                </span>
                <span className="text-text-muted">{when(person.at)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
const CLOSE_ICON = <XIcon size={22} aria-hidden />;

/**
 * What holds OneJur from answering new contacts (atendimento-7), each with whose it is and its step: how the firm works
 * and the areas it serves not said, the firm's profile not approved (OneJur writing it is OneJur's work, said as such).
 */
function Holds({ facts, served }: { facts: SetupFacts; served: number }) {
  const go = (href: string, words: string) =>
    facts.manages ? (
      <ButtonLink href={href} variant="outline" size="sm">
        {words}
      </ButtonLink>
    ) : (
      <span className="text-text-secondary-dark">{t("attendant.hold.manager_says")}</span>
    );
  const line = (tone: "warning" | "info", text: string, act: ReactNode) => (
    <Notice tone={tone}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span>{text}</span>
        {act}
      </span>
    </Notice>
  );
  if (!facts.operation?.answered_at) {
    return line(
      "warning",
      t("attendant.hold.operation"),
      go("/configurar?passo=operacao", t("attendant.hold.operation_go")),
    );
  }
  const profile =
    facts.profile_state === "approved"
      ? null
      : facts.profile_state === "writing"
        ? line("info", t("attendant.hold.profile_writing"), null)
        : line(
            "warning",
            t(facts.profile_state === "failed" ? "attendant.hold.profile_failed" : "attendant.hold.profile_draft"),
            go("/configurar?passo=perfil", t("attendant.hold.profile_go")),
          );
  const areas =
    served === 0
      ? line("warning", t("attendant.hold.areas"), go("/configurar?passo=operacao", t("attendant.served_go")))
      : null;
  return (
    <>
      {profile}
      {areas}
    </>
  );
}

/** One fact of the profile under its name; a wide one takes the whole row. */
function Fact({ name, wide, children }: { name: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", wide && "sm:col-span-3")}>
      <dt className="text-text-muted">{name}</dt>
      <dd className="text-text-primary m-0 [overflow-wrap:anywhere] whitespace-pre-line">{children}</dd>
    </div>
  );
}

/**
 * "Como o escritório fala com os clientes" (ID-035; the review of 2026-12-17, atendimento-7): the profile OneJur
 * follows in every conversation, as it is in force, changed in place by who manages the firm account. Before one is in
 * force the card is not drawn: the head says what holds it, with its step.
 */
function ProfileCard({ version, manages }: { version: PersonalityVersion; manages: boolean }) {
  const profile = version.profile;
  return (
    <Card>
      <CardTitle
        icon={<ChatCircleTextIcon size={22} aria-hidden />}
        hint={t("attendant.profile_hint")}
        state={{ tone: "done", label: t("attendant.profile_in_use", { day: shownDay(version.at) }) }}
        aside={
          manages ? (
            <ProfileChange
              version={version.id}
              profile={profile}
              words={{
                ...profileWords(),
                change: t("attendant.profile_change"),
                lead: t("attendant.profile_lead"),
                save: t("attendant.profile_save"),
                saving: t("attendant.saving"),
                saved: t("attendant.profile_saved"),
                cancel: t("attendant.profile_cancel"),
                close: t("rooms.close"),
              }}
            />
          ) : null
        }
      >
        {it("setup.profile_title")}
      </CardTitle>
      <dl className="m-0 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        <Fact name={it("setup.profile_treatment")}>{it(`setup.profile_treatment.${profile.tratamento}`)}</Fact>
        <Fact name={it("setup.profile_tone")}>{it(`setup.profile_tone.${profile.tom}`)}</Fact>
        <Fact name={it("setup.profile_length")}>{it(`setup.profile_length.${profile.tamanho}`)}</Fact>
        {profile.apresentacao.sobre ? (
          <Fact name={it("setup.profile_about")} wide>
            {profile.apresentacao.sobre}
          </Fact>
        ) : null}
        {profile.fora_do_horario ? (
          <Fact name={it("setup.profile_out_of_hours")} wide>
            {profile.fora_do_horario}
          </Fact>
        ) : null}
        {profile.evitar.length > 0 ? (
          <Fact name={it("setup.profile_avoid")} wide>
            {profile.evitar.join("\n")}
          </Fact>
        ) : null}
      </dl>
      {profile.areas.map((area) => (
        <section key={area.area} className="border-grey-100 flex flex-col gap-2 border-t pt-3">
          <h3 className="text-text-primary m-0 text-sm font-bold">{area.area}</h3>
          <dl className="m-0 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Fact name={it("setup.profile_accepts_field")}>{area.aceita}</Fact>
            <Fact name={it("setup.profile_declines_field")}>{area.nao_aceita}</Fact>
          </dl>
        </section>
      ))}
      {manages ? null : <p className="text-text-muted m-0 text-sm">{t("attendant.profile_manager_only")}</p>}
    </Card>
  );
}

export default async function AttendantPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const asked = params.aba;
  const tab: Tab = TABS.find((name) => name === asked) ?? "perfil";
  const referredMonth =
    tab === "areas" && typeof params.indicadas === "string" && REFERRED_MONTH.test(params.indicadas)
      ? params.indicadas
      : null;
  const header = (
    <PageHeader
      title={t("attendant.title")}
      hint={t("attendant.hint")}
      aside={
        <Link href="/atendimento" className="text-primary text-sm font-semibold">
          {t("rooms.back")}
        </Link>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readAttendant(claims, referredMonth ? `${referredMonth}-01` : null).catch(() => null);
  if (!read || !read.viewer.ok || !read.view) {
    return (
      <>
        {header}
        <CardFailed what={t("attendant.what")} />
      </>
    );
  }
  const view = read.view;
  const hours = tab === "horarios" ? await readMeetingHours(claims).catch(() => null) : null;
  const autonomy = tab === "sozinho" ? await readFirmAutonomy(claims).catch(() => null) : null;
  const messages = tab === "mensagens" ? await readFirmMessages(claims).catch(() => null) : null;
  const testCases = tab === "teste" && view.manages ? await readTestCases(claims).catch(() => null) : null;
  const personality = tab === "perfil" ? await readFirmPersonality(claims).catch(() => null) : null;
  const setup = await readSetupFacts(claims).catch(() => null);
  const facts = setup?.viewer.ok ? setup.facts : null;
  const done = (["colega_novo", "colega_salvo"] as const).find((said) => said === params.feito) ?? null;
  const areaName = new Map(view.unserved.map((area) => [area.key, area.name]));
  const servedName = new Map(
    view.served.flatMap((area) => (area.law_area ? [[area.law_area, area.name] as const] : [])),
  );
  const errors = atendimentoRefusals([
    "attendant_name_invalid",
    "colleague_not_aware",
    "colleague_invalid",
    "colleague_contact_required",
    "colleague_areas_required",
    "area_served",
    "law_area_unknown",
    "colleague_not_found",
  ]);
  const formWords = {
    add: t("attendant.colleague_add"),
    edit: t("attendant.colleague_edit"),
    name: t("attendant.colleague_name"),
    oab_uf: t("attendant.colleague_oab_uf"),
    oab_number: t("attendant.colleague_oab_number"),
    city: t("attendant.colleague_city"),
    phone: t("attendant.colleague_phone"),
    email: t("attendant.colleague_email"),
    areas: t("attendant.colleague_areas"),
    aware: t("attendant.colleague_aware"),
    save: t("attendant.save"),
    saving: t("attendant.saving"),
    close: t("attendant.colleague_close"),
    edit_title: t("attendant.colleague_edit_title"),
    oab_uf_choose: t("attendant.colleague_oab_uf_choose"),
    failed: t("error.failed"),
  };
  const acts = {
    back: t("notices.back"),
    confirm: t("notices.confirm"),
    save: t("notices.confirm"),
    working: t("notices.working"),
    failed: t("error.failed"),
    errors,
  };
  return (
    <>
      {header}
      <Card>
        <span className="text-text-primary font-semibold">
          {view.name
            ? assistantWho(view.firm, view.name)
            : t("attendant.unnamed", { who: assistantWho(view.firm, null) })}
        </span>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
          <dt className="text-text-muted">{t("attendant.fact.number")}</dt>
          <dd className="text-text-primary m-0">
            {view.number ? (
              phone(view.number.display_phone)
            ) : (
              <span className="flex flex-wrap gap-x-2">
                {t("attendant.no_number")}
                {view.manages ? (
                  <Link href="/settings/conexoes" className="text-primary font-semibold">
                    {t("notices.blocker_go")}
                  </Link>
                ) : null}
              </span>
            )}
          </dd>
          <dt className="text-text-muted">{t("attendant.fact.areas")}</dt>
          <dd className="text-text-primary m-0">{view.served.length}</dd>
          <dt className="text-text-muted">{t("attendant.fact.colleagues")}</dt>
          <dd className="text-text-primary m-0">{view.colleagues.length}</dd>
        </dl>
        {facts ? <Holds facts={facts} served={view.served.length} /> : null}
      </Card>
      <nav aria-label={t("attendant.tabs")} className="border-grey-100 flex flex-wrap gap-x-1 border-b">
        {TABS.filter((name) => name !== "teste" || view.manages).map((name) => (
          <Link
            key={name}
            href={`/atendimento/atendente?aba=${name}`}
            aria-current={tab === name ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap no-underline",
              tab === name ? "border-primary text-text-primary" : "text-text-secondary-dark border-transparent",
            )}
          >
            {t(`attendant.tab.${name}`)}
          </Link>
        ))}
      </nav>
      {tab === "teste" ? (
        <Card>
          <CardTitle icon={<DeviceMobileIcon size={22} aria-hidden />} hint={t("test.hint")}>
            {t("test.title")}
          </CardTitle>
          <Notice tone="info">{t("test.simulation")}</Notice>
          {view.manages === false ? (
            <p className="text-text-muted m-0 text-sm">{t("attendant.manager_only")}</p>
          ) : testCases?.viewer.ok && testCases.cases ? (
            <TestPhone
              cases={testCases.cases.map((item) => ({
                value: item.id,
                label: t("test.as_case", {
                  number: String(item.number),
                  client: item.client ?? t("test.no_client"),
                  area: item.area ?? t("test.no_area"),
                }),
              }))}
              words={{
                as: t("test.as"),
                as_new: t("test.as_new"),
                as_hint: t("test.as_hint"),
                again: t("test.again"),
                conversation: t("test.conversation"),
                empty: t("test.empty"),
                waiting: t("test.waiting"),
                message: t("test.message"),
                send: t("test.send"),
                sending: t("test.sending"),
                failed: t("error.failed"),
                slow: t("test.slow"),
                open_case: t("test.open_case"),
                open_case_area: t("test.open_case_area", { area: "{area}" }),
                refer: t("test.refer", { name: "{name}", area: "{area}" }),
                call_team: t("test.call_team"),
                call_team_why: t("test.call_team_why", { why: "{why}" }),
                triage: t("test.triage"),
                meeting: t("test.meeting"),
                held: t("test.held"),
                approval: t("test.approval"),
              }}
              errors={atendimentoRefusals([
                "test_limit",
                "test_waiting",
                "test_long",
                "test_text",
                "test_not_found",
                "case_not_found",
                "not_allowed",
              ])}
            />
          ) : (
            <CardFailed what={t("test.what")} />
          )}
        </Card>
      ) : tab === "mensagens" ? (
        <Messages view={messages} firm={view.firm} attendant={view.name} />
      ) : tab === "sozinho" ? (
        autonomy?.viewer.ok ? (
          <Card>
            <CardTitle icon={<RobotIcon size={22} aria-hidden />} hint={t("attendant.alone_hint")}>
              {t("attendant.alone_title")}
            </CardTitle>
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {autonomy.decisions
                .filter((decision) => ALONE.includes(decision.key))
                .map((decision) => (
                  <Decision key={decision.key} decision={decision} />
                ))}
            </ul>
          </Card>
        ) : (
          <CardFailed what={t("attendant.alone_what")} />
        )
      ) : tab === "horarios" ? (
        <Hours view={hours?.viewer.ok ? hours.view : null} />
      ) : tab === "perfil" ? (
        <>
          <Card>
            <CardTitle icon={<IdentificationCardIcon size={22} aria-hidden />} hint={t("attendant.name_hint")}>
              {t("attendant.name_title")}
            </CardTitle>
            <p className="text-text-secondary-dark m-0 text-sm">
              {t("attendant.presents", {
                greeting: t("turn.greeting", { who: assistantWho(view.firm, view.name) }),
              })}
            </p>
            {view.manages ? (
              <AttendantName
                current={view.name}
                words={{
                  label: t("attendant.name_label"),
                  hint: t("attendant.name_field_hint"),
                  save: t("attendant.save"),
                  saving: t("attendant.saving"),
                  saved: t("attendant.saved"),
                  failed: t("error.failed"),
                }}
                errors={errors}
              />
            ) : (
              <p className="text-text-muted m-0 text-sm">{t("attendant.manager_only")}</p>
            )}
          </Card>
          {!personality?.viewer.ok ? (
            <CardFailed what={t("attendant.profile_what")} />
          ) : personality.personality?.approved ? (
            <ProfileCard version={personality.personality.approved} manages={facts?.manages ?? false} />
          ) : null}
        </>
      ) : (
        <>
          <Card>
            <CardTitle icon={<UserSoundIcon size={22} aria-hidden />}>{t("attendant.served_title")}</CardTitle>
            {view.served.length > 0 ? (
              <p className="m-0 flex flex-wrap gap-2">
                {view.served.map((area) => (
                  <Chip key={area.name}>{area.name}</Chip>
                ))}
              </p>
            ) : (
              <p className="text-text-muted m-0 text-sm">{t("attendant.served_none")}</p>
            )}
            {view.manages ? (
              <Link href="/configurar?passo=operacao" className="text-primary text-sm font-semibold">
                {t("attendant.served_go")}
              </Link>
            ) : null}
          </Card>
          <Card>
            <CardTitle icon={<HandshakeIcon size={22} aria-hidden />} hint={t("attendant.colleagues_hint")}>
              {t("attendant.colleagues_title")}
            </CardTitle>
            {done ? (
              <Notice tone="success">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>{t(done === "colega_novo" ? "attendant.colleague_added" : "attendant.colleague_saved")}</span>
                  <Link href="/atendimento/atendente?aba=areas" scroll={false} className="text-primary font-semibold">
                    {t("attendant.colleague_close")}
                  </Link>
                </span>
              </Notice>
            ) : null}
            {view.colleagues.length === 0 ? (
              <EmptyState
                illustration="equipe"
                title={t("attendant.colleagues_empty_title")}
                line={t("attendant.colleagues_empty_line")}
                action={
                  view.manages ? (
                    <ColleagueForm
                      colleague={null}
                      areas={view.unserved}
                      words={formWords}
                      errors={errors}
                      closeIcon={CLOSE_ICON}
                    />
                  ) : null
                }
              />
            ) : (
              <ul className="m-0 flex list-none flex-col p-0">
                {view.colleagues.map((colleague) => (
                  <li
                    key={colleague.id}
                    className="border-grey-100 flex flex-col gap-2 border-t py-3 first:border-t-0 first:pt-0"
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-text-primary min-w-0 font-semibold [overflow-wrap:anywhere]">
                        {colleague.name}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="text-text-muted text-xs">
                          {colleague.referrals === 1
                            ? t("attendant.colleague_referrals_one")
                            : t("attendant.colleague_referrals", { count: colleague.referrals })}
                        </span>
                        {view.manages ? (
                          <>
                            <ColleagueForm
                              colleague={{
                                id: colleague.id,
                                name: colleague.name,
                                oabUf: colleague.oab_uf,
                                oabNumber: colleague.oab_number,
                                city: colleague.city,
                                phone: colleague.phone ?? "",
                                email: colleague.email ?? "",
                                areas: colleague.areas,
                              }}
                              areas={view.unserved}
                              words={formWords}
                              errors={errors}
                              closeIcon={CLOSE_ICON}
                            />
                            <ActsMenu
                              label={t("attendant.colleague_acts", { name: colleague.name })}
                              icon={<DotsThreeIcon size={22} weight="bold" aria-hidden />}
                              acts={[
                                {
                                  key: `remove-${colleague.id}`,
                                  label: t("attendant.colleague_remove"),
                                  title: t("attendant.colleague_remove_title", { name: colleague.name }),
                                  line: t("attendant.colleague_remove_line"),
                                  run: removeColleagueAction.bind(null, colleague.id),
                                },
                              ]}
                              words={acts}
                            />
                          </>
                        ) : null}
                      </span>
                    </span>
                    <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm">
                      <dt className="text-text-muted">{t("attendant.fact.oab")}</dt>
                      <dd className="text-text-primary m-0">
                        {formatOab({ uf: colleague.oab_uf, number: colleague.oab_number })}
                      </dd>
                      {colleague.city ? (
                        <>
                          <dt className="text-text-muted">{t("attendant.colleague_city")}</dt>
                          <dd className="text-text-primary m-0">{colleague.city}</dd>
                        </>
                      ) : null}
                      {colleague.phone ? (
                        <>
                          <dt className="text-text-muted">{t("attendant.colleague_phone")}</dt>
                          <dd className="text-text-primary m-0">{formatPhoneBr(colleague.phone)}</dd>
                        </>
                      ) : null}
                      {colleague.email ? (
                        <>
                          <dt className="text-text-muted">{t("attendant.colleague_email")}</dt>
                          <dd className="text-text-primary m-0 [overflow-wrap:anywhere]">{colleague.email}</dd>
                        </>
                      ) : null}
                    </dl>
                    <span className="flex flex-wrap gap-2">
                      {colleague.areas.map((key) => (
                        <Chip key={key}>
                          {areaName.get(key) ??
                            (servedName.has(key)
                              ? t("attendant.area_served_now", { name: servedName.get(key) ?? "" })
                              : t("attendant.area_gone"))}
                        </Chip>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {view.manages ? (
              view.colleagues.length > 0 ? (
                <ColleagueForm
                  colleague={null}
                  areas={view.unserved}
                  words={formWords}
                  errors={errors}
                  closeIcon={CLOSE_ICON}
                />
              ) : null
            ) : (
              <p className="text-text-muted m-0 text-sm">{t("attendant.manager_only")}</p>
            )}
          </Card>
          {/* A link from the Funil or the chip lands on the card it names, also after the page streamed in. */}
          <IntoView key={referredMonth ?? "ultimas"} id="indicacoes" />
          {referredMonth ? (
            <ReferredMonth month={referredMonth} list={read.referrals} />
          ) : view.referrals.length > 0 ? (
            <Card id="indicacoes" className="scroll-mt-24">
              <CardTitle icon={<HandshakeIcon size={22} aria-hidden />}>{t("attendant.referrals_title")}</CardTitle>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {view.referrals.map((referral) => (
                  <li key={`${referral.conversation}-${referral.at}`} className="flex flex-wrap gap-x-3 text-sm">
                    <Link href={`/atendimento?c=${referral.conversation}`} className="text-primary font-semibold">
                      {referral.contact}
                    </Link>
                    <span className="text-text-secondary-dark">
                      {t("attendant.referral_line", { area: referral.area, colleague: referral.colleague })}
                    </span>
                    <span className="text-text-muted">{when(referral.at)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      )}
      <LiveTopics topics={["conversas"]} />
    </>
  );
}
