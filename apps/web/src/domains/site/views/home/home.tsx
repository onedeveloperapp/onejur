// The public home of OneJur (parity SP-001, SP-015, SP-016, SP-A05): a sales page for the partners and the team of a
// mass-litigation firm, in a fixed order. Each chapter is an object recognized before a word is read, with little beside
// it: the whole system's window on the deep top; a phone with the client's question answered on the firm's WhatsApp; a
// radar over the lawsuits; two photos of a client's papers, a sheet of a petition, the calendar of a deadline and a
// folder for the court, with the three ways of filing; the switches of what the firm lets OneJur decide alone, on the
// deep band; a document made a model and a spreadsheet brought in; the firm's questions (the one place the first module
// is named, in a line); the closing call, and the same action fixed on a phone. It sells OneJur's core, never one of its
// applications. Every figure carries invented data and says so; nothing here is a metric, a client's logo, a
// testimonial or a price. The main action follows the site's stage, as the header's does (D5). Static: the words are
// said on the server and the frame is read at the build and when its tag moves.
import {
  ArchiveIcon,
  BriefcaseIcon,
  CalendarBlankIcon,
  CalendarCheckIcon,
  ChatCircleTextIcon,
  ClockIcon,
  FileTextIcon,
  FolderIcon,
  FolderPlusIcon,
  NewspaperIcon,
  PenNibIcon,
  PulseIcon,
  RobotIcon,
  ScalesIcon,
  SealCheckIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  StackIcon,
  UserCheckIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { buttonClass } from "../../../../ui/button.tsx";
import type { SiteFrame } from "../../queries.ts";
import { primaryAction } from "../frame.tsx";
import { t } from "../words.ts";
import { Closing } from "./closing.tsx";
import { KpiChip, MessageChip, ProductComposition } from "./composition.tsx";
import {
  calendarMonthOf,
  dayInWords,
  dayMonth,
  dayMonthYear,
  EXAMPLE_DEADLINE,
  EXAMPLE_IMPORT,
  EXAMPLE_PACKAGE_NAMES,
  EXAMPLE_PERSON,
  EXAMPLE_SYSTEM,
  EXAMPLE_WINDOW,
  importLines,
  monthInWords,
  RADAR_LAWSUITS,
  SYSTEMS,
  weekdayOf,
  type ExampleHolder,
} from "./examples.ts";
import { Faq } from "./faq.tsx";
import { FeatureRows, SmallCards } from "./feature-rows.tsx";
import { CalendarFigure, DocumentsFigure, PackageFigure, PieceFigure } from "./figures.tsx";
import { AutonomyPanel, ModelImportPanel, PortfolioImportPanel } from "./firm-screens.tsx";
import { FirmWindow, type WindowColumn } from "./firm-window.tsx";
import { Hero, type HeroAction } from "./hero.tsx";
import { ClientChat, PhoneFrame, PhoneStage } from "./phone.tsx";
import { Showcase } from "./showcase.tsx";
import type { HomeIslands } from "./islands.ts";
import { HUE, type Hue } from "./tone.ts";

/** Who has a case, with one hue per holder across the window. */
const HOLDER_HUE: Record<ExampleHolder, Hue> = {
  onejur: "primary",
  client: "accent-2",
  firm: "accent-4",
  court: "accent-1",
};

/** When the client of the conversation asked, late at night, and when the firm's number answered: at once. */
const CHAT_TIME = "23:41";
/** When she thanked. */
const CHAT_THANKS_TIME = "23:42";

/**
 * Each decision of the control panel by the product's own name, with the ways the product lets a firm choose for it
 * (`autonomy_decisions`: auto, sampled, approval), and the one the example firm chose.
 */
const AUTONOMY_ROWS = [
  { key: "document_check", modes: ["auto", "sampled", "approval"], mode: "auto" },
  { key: "reply_client", modes: ["auto", "sampled", "approval"], mode: "sampled" },
  { key: "deadline_confirm", modes: ["auto", "approval"], mode: "approval" },
  { key: "piece_text", modes: ["auto", "approval"], mode: "approval" },
  { key: "send_signature_papers", modes: ["auto", "approval"], mode: "auto" },
] as const;

/** The anchor of the first chapter, where "Ver como funciona" leads while the main action is the contact. */
const FIRST_CHAPTER = "atendimento";

const count = (value: number) => value.toLocaleString("pt-BR");

/** The model's text in its words and its marks: each `[[...]]` is a mark OneJur fills for each client. */
const modelParts = (text: string) =>
  text
    .split(/(\[\[[A-Z_]+\]\])/u)
    .filter(Boolean)
    .map((part) => ({ text: part, mark: /^\[\[[A-Z_]+\]\]$/u.test(part) }));

/**
 * The home, its islands handed in by the page that draws it (islands.ts says why), with the motion's stylesheet the
 * page loads beside them.
 */
export function HomeView({ frame, islands }: { frame: SiteFrame; islands: HomeIslands }) {
  const { RevealWatcher, SourceRadar, StickyCta, TypingLine } = islands;
  const primary: HeroAction = primaryAction(frame);
  const contact: HeroAction = { href: "/contato", label: t("cta.contact") };
  // The second action is the contact when the main one is not; while the main one is the contact, the top leads to
  // the first chapter instead, and the other places have one action.
  const second = primary.href === contact.href ? undefined : contact;
  const sample = t("home.sample");

  const deadline = EXAMPLE_DEADLINE.ok ? EXAMPLE_DEADLINE.result : null;
  const dueDay = deadline ? dayMonth(deadline.dueOn) : "";
  const deadlineDays = deadline ? t("home.window.deadline_days", { days: deadline.days }) : "";

  const columns: WindowColumn[] = EXAMPLE_WINDOW.columns.map((column) => ({
    key: column.step,
    label: t(`home.window.step.${column.step}`),
    total: String(column.total),
    cases: column.cases.map((item) => ({
      seq: item.seq,
      client: item.client,
      days: t(`home.window.days_${item.days === 1 ? "one" : "many"}`, { count: item.days }),
      holder: t(`home.window.holder.${item.holder}`),
      holderHue: HOLDER_HUE[item.holder],
    })),
  }));

  const modes = {
    auto: t("home.autonomy.mode.auto"),
    sampled: t("home.autonomy.mode.sampled"),
    approval: t("home.autonomy.mode.approval"),
  };

  // The price's question only while there is no price to show (D5).
  const faq = ([1, 2, 3, 4, 5, 6, 7, 8, 9] as const)
    .filter((n) => n < 9 || frame.stage === "contact")
    .map((n) => ({
      question: t(`home.faq.${n}.question`),
      answer: t(`home.faq.${n}.answer`),
    }));

  const radar = [
    { n: 1, icon: <NewspaperIcon size={16} />, hue: "accent-4" },
    { n: 2, icon: <ClockIcon size={16} />, hue: "accent-1" },
    { n: 3, icon: <PulseIcon size={16} />, hue: "accent-4" },
    { n: 4, icon: <SealCheckIcon size={16} />, hue: "accent-4" },
    { n: 5, icon: <ShieldCheckIcon size={16} />, hue: "accent-2" },
  ] as const;

  const month = deadline ? calendarMonthOf(deadline) : null;
  const holiday = deadline?.skipped.find((span) => span.reason === "holiday");

  return (
    <>
      <Hero
        badge={t("home.badge")}
        lead={t("home.title.lead")}
        rest={t("home.title.rest")}
        subtitle={t("home.subtitle")}
        primary={primary}
        secondary={second ?? { href: `#${FIRST_CHAPTER}`, label: t("home.how") }}
        strip={{ label: t("home.systems"), items: SYSTEMS }}
        media={
          <ProductComposition
            frame={
              <FirmWindow
                label={t("home.window.label")}
                sample={sample}
                search={t("home.window.search")}
                add={t("home.window.add")}
                numbers={[
                  {
                    icon: <FolderIcon size={16} />,
                    hue: "primary",
                    label: t("home.window.number.going"),
                    value: count(EXAMPLE_WINDOW.going),
                    delta: EXAMPLE_WINDOW.goingDelta,
                  },
                  {
                    icon: <FolderPlusIcon size={16} />,
                    hue: "accent-2",
                    label: t("home.window.number.opened"),
                    value: count(EXAMPLE_WINDOW.opened),
                  },
                  {
                    icon: <ScalesIcon size={16} />,
                    hue: "accent-4",
                    label: t("home.window.number.filed"),
                    value: count(EXAMPLE_WINDOW.filed),
                  },
                  {
                    icon: <ArchiveIcon size={16} />,
                    hue: "accent-1",
                    label: t("home.window.number.closed"),
                    value: count(EXAMPLE_WINDOW.closed),
                  },
                ]}
                boardTitle={t("home.window.board")}
                columns={columns}
                waitingTitle={t("home.window.waiting")}
                waiting={[
                  {
                    title: t("home.window.waiting_today"),
                    items: [
                      { icon: <CalendarBlankIcon size={14} />, hue: "accent-1", text: t("home.window.hearing") },
                      {
                        icon: <ClockIcon size={14} />,
                        hue: "accent-1",
                        text: t("home.window.deadline", { day: dueDay }),
                      },
                    ],
                  },
                  {
                    title: t("home.window.waiting_onejur"),
                    items: [
                      {
                        icon: <FileTextIcon size={14} />,
                        hue: "primary",
                        text: t("home.window.review", { seq: EXAMPLE_WINDOW.review }),
                      },
                      {
                        icon: <StackIcon size={14} />,
                        hue: "accent-4",
                        text: t("home.window.file", { seq: EXAMPLE_WINDOW.file }),
                      },
                    ],
                  },
                ]}
              />
            }
            satellites={[
              {
                position: "top-right",
                children: (
                  <MessageChip
                    author={t("home.window.now_author")}
                    text={t("home.window.now_text", { seq: EXAMPLE_WINDOW.writing })}
                    icon={<RobotIcon size={18} />}
                    hue="primary"
                  />
                ),
              },
              {
                position: "bottom-left",
                floatDelay: 1.2,
                children: (
                  <KpiChip label={t("home.window.deadline_card")} value={dueDay} delta={deadlineDays} hue="accent-1" />
                ),
              },
            ]}
          />
        }
      />

      <PhoneStage
        id={FIRST_CHAPTER}
        eyebrow={t("home.client.eyebrow")}
        title={t("home.client.title")}
        subtitle={t("home.client.subtitle")}
        caption={sample}
        phone={
          <div role="img" aria-label={t("home.chat.label", { time: CHAT_TIME })} data-figura="telefone-conversa">
            <PhoneFrame time={CHAT_TIME}>
              <ClientChat
                firm={t("home.chat.firm")}
                status={t("home.chat.status")}
                inputLabel={t("home.chat.input")}
                messages={[
                  { from: "client", text: t("home.chat.1"), time: CHAT_TIME },
                  { from: "firm", text: t("home.chat.2", { name: EXAMPLE_PERSON.split(" ")[0]! }), time: CHAT_TIME },
                  { from: "firm", text: t("home.chat.3"), time: CHAT_TIME },
                  { from: "client", text: t("home.chat.4"), time: CHAT_THANKS_TIME },
                ]}
              />
            </PhoneFrame>
          </div>
        }
        left={[
          {
            icon: <ChatCircleTextIcon size={20} />,
            hue: "accent-2",
            title: t("home.client.1.title"),
            body: t("home.client.1.body"),
          },
          {
            icon: <BriefcaseIcon size={20} />,
            hue: "secondary",
            title: t("home.client.2.title"),
            body: t("home.client.2.body"),
          },
        ]}
        right={[
          {
            icon: <UsersThreeIcon size={20} />,
            hue: "accent-4",
            title: t("home.client.3.title"),
            body: t("home.client.3.body"),
          },
          {
            icon: <UserCheckIcon size={20} />,
            hue: "accent-1",
            title: t("home.client.4.title"),
            body: t("home.client.4.body"),
          },
        ]}
      />

      <Showcase
        paper
        mediaSide="start"
        eyebrow={t("home.follow.eyebrow")}
        eyebrowHue="accent-4"
        title={t("home.follow.title")}
        subtitle={t("home.follow.subtitle")}
        chips={[
          { icon: <NewspaperIcon size={16} />, hue: "accent-4", label: t("home.follow.source.1") },
          { icon: <PulseIcon size={16} />, hue: "accent-4", label: t("home.follow.source.2") },
          { icon: <ClockIcon size={16} />, hue: "accent-1", label: t("home.follow.source.3") },
          { icon: <CalendarBlankIcon size={16} />, hue: "accent-4", label: t("home.follow.source.4") },
          { icon: <ChatCircleTextIcon size={16} />, hue: "accent-2", label: t("home.follow.source.5") },
        ]}
        media={
          <div data-figura="radar-processos">
            <SourceRadar
              label={t("home.radar.label")}
              sample={sample}
              pauseLabel={t("home.autoplay.pause")}
              playLabel={t("home.autoplay.play")}
              gotoLabels={radar.map(({ n }) => t("home.radar.goto", { n }))}
              items={radar.map(({ n, icon, hue }) => {
                const values = { number: RADAR_LAWSUITS[n - 1]!, day: dueDay, days: deadline?.days ?? 0 };
                return {
                  icon,
                  hue: HUE[hue],
                  source: t(`home.radar.${n}.source`),
                  title: t(`home.radar.${n}.title`, values),
                  detail: t(`home.radar.${n}.detail`, values),
                  action: t(`home.radar.${n}.action`),
                };
              })}
            />
          </div>
        }
      />

      <FeatureRows
        title={t("home.work.title")}
        subtitle={t("home.work.subtitle")}
        start="media"
        items={[
          {
            title: t("home.docs.title"),
            body: t("home.docs.body"),
            caption: sample,
            media: (
              <DocumentsFigure
                label={t("home.docs.label")}
                identity={t("home.docs.identity")}
                accepted={t("home.docs.accepted")}
                poor={t("home.docs.poor")}
                retake={t("home.docs.retake")}
              />
            ),
          },
          {
            title: t("home.piece.title"),
            body: t("home.piece.body"),
            caption: sample,
            media: (
              <PieceFigure
                label={t("home.piece.label")}
                heading={t("home.piece.heading")}
                badge={t("home.piece.badge")}
                gap={t("home.piece.gap")}
                sourcesTitle={t("home.piece.sources")}
                sources={[t("home.piece.source.1"), t("home.piece.source.2"), t("home.piece.source.3")]}
                sourceState={t("home.piece.source_state")}
              />
            ),
          },
          ...(deadline && month
            ? [
                {
                  title: t("home.deadline.title"),
                  body: t("home.deadline.body"),
                  caption: sample,
                  media: (
                    <CalendarFigure
                      label={t("home.deadline.label", {
                        month: monthInWords(month.year, month.month),
                        days: deadline.days,
                        published: dayInWords(deadline.publishedOn ?? deadline.triggerDay),
                        due: dayInWords(deadline.dueOn),
                        holiday: holiday ? dayInWords(holiday.from) : "",
                      })}
                      title={capitalize(monthInWords(month.year, month.month))}
                      month={month}
                      legend={{
                        published: t("home.deadline.published"),
                        counted: t("home.deadline.counted"),
                        holiday: t("home.deadline.holiday"),
                      }}
                      due={t("home.deadline.due", {
                        day: dayMonthYear(deadline.dueOn),
                        weekday: weekdayOf(deadline.dueOn),
                      })}
                    />
                  ),
                },
              ]
            : []),
          {
            title: t("home.package.title"),
            body: t("home.package.body"),
            bullets: [t("home.package.way.hand"), t("home.package.way.screen"), t("home.package.way.channel")],
            hue: "accent-4",
            caption: sample,
            media: (
              <PackageFigure
                label={t("home.package.label", { system: EXAMPLE_SYSTEM })}
                system={EXAMPLE_SYSTEM}
                ready={t("home.package.ready")}
                names={EXAMPLE_PACKAGE_NAMES}
              />
            ),
          },
        ]}
      >
        <div className="flex flex-col items-center gap-10">
          <div className="w-full">
            <SmallCards
              items={[
                {
                  icon: <PenNibIcon size={24} />,
                  hue: "accent-1",
                  title: t("home.more.signature.title"),
                  body: t("home.more.signature.body"),
                },
                {
                  icon: <SealCheckIcon size={24} />,
                  hue: "secondary",
                  title: t("home.more.dossier.title"),
                  body: t("home.more.dossier.body"),
                },
                {
                  icon: <CalendarCheckIcon size={24} />,
                  hue: "accent-4",
                  title: t("home.more.hearing.title"),
                  body: t("home.more.hearing.body"),
                },
              ]}
            />
          </div>
          <Link href={primary.href} className={buttonClass("primary")}>
            {primary.label}
          </Link>
        </div>
      </FeatureRows>

      <Showcase
        deep
        eyebrow={t("home.control.eyebrow")}
        title={t("home.control.title")}
        subtitle={t("home.control.subtitle")}
        bullets={[t("home.control.point.1"), t("home.control.point.2")]}
        actions={{ primary, secondary: second }}
        caption={sample}
        media={
          <div data-figura="painel-autonomia" className="flex flex-col gap-4">
            <TypingLine
              label={t("home.typing.label")}
              listLabel={t("home.typing.list")}
              icon={<RobotIcon size={22} />}
              phrases={([1, 2, 3, 4, 5] as const).map((n) => t(`home.typing.${n}`, { seq: EXAMPLE_WINDOW.writing }))}
              pauseLabel={t("home.autoplay.pause")}
              playLabel={t("home.autoplay.play")}
            />
            <AutonomyPanel
              title={t("home.autonomy.title")}
              icon={<SlidersHorizontalIcon size={18} />}
              rows={AUTONOMY_ROWS.map((row) => ({
                label: t(`home.autonomy.${row.key}`),
                modes: row.modes.map((mode) => modes[mode]),
                mode: (row.modes as readonly string[]).indexOf(row.mode),
              }))}
              footer={t("home.autonomy.footer")}
            />
          </div>
        }
      />

      <FeatureRows
        title={t("home.arrive.title")}
        subtitle={t("home.arrive.subtitle")}
        items={[
          {
            title: t("home.models.title"),
            body: t("home.models.body"),
            caption: sample,
            media: (
              <div data-figura="modelo-do-escritorio">
                <ModelImportPanel
                  fileName={t("home.models.file")}
                  fileMeta={t("home.models.file_meta")}
                  step={t("home.models.step")}
                  modelTitle={t("home.models.model")}
                  modelBadge={t("home.models.badge")}
                  parts={modelParts(t("home.models.text"))}
                  mayErr={t("home.may_err")}
                />
              </div>
            ),
          },
          {
            title: t("home.import.title"),
            body: t("home.import.body"),
            action: primary,
            caption: sample,
            media: (
              <div data-figura="planilha-carteira">
                <PortfolioImportPanel
                  fileName={t("home.import.file")}
                  fileMeta={t("home.import.file_meta", { count: count(importLines()) })}
                  columns={[t("home.import.col.number"), t("home.import.col.client"), t("home.import.col.result")]}
                  rows={EXAMPLE_IMPORT.rows.map((row) => ({
                    number: row.number,
                    client: row.client,
                    kind: row.kind,
                    result: t(`home.import.kind.${row.kind}`),
                  }))}
                  summary={(["open", "known", "unread"] as const).map((kind) => ({
                    kind,
                    label: t(`home.import.count.${kind}`, { count: count(EXAMPLE_IMPORT.counts[kind]) }),
                  }))}
                />
              </div>
            ),
          },
        ]}
      />

      <Faq
        title={t("home.faq.title")}
        subtitle={t("home.faq.subtitle")}
        items={faq}
        aside={{ title: t("home.faq.aside_title"), body: t("home.faq.aside_body"), action: contact }}
      />

      <Closing
        title={t(`home.final.title.${frame.stage}`)}
        subtitle={t(`home.final.subtitle.${frame.stage}`)}
        action={primary}
        secondary={second}
      />

      <StickyCta href={primary.href} label={primary.label} />
      <RevealWatcher />
    </>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
