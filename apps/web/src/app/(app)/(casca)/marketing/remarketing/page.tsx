// The Remarketing (docs/PLANO.md F12; parity MK-014 to MK-020; the owner named it on 2026-12-16): when a person stops
// answering, OneJur writes again by the rule of their card's stage on the Funil and, with no answer, loses the card
// with the stage's reason. For any person of the firm (a support visit only reads), one of the firm's own areas
// (`?area=`, the first by name when none is asked) with the month's numbers (`?mes=`, this one by default): the
// messages that went and to how many people, how many answered after one, the cards lost for the silence; then each
// stage's rule in words, changed by who decides for the firm in its panel (`?etapa=`); then who is in remarketing now,
// the next to change first, each stopped in place. What keeps every message from going (OneJur's replies wait for an
// approval, no number is connected) is said first. A read that failed is said, never drawn as empty. The page follows
// the firm's Funil by itself (the mark `funil`).
import { ArrowsClockwiseIcon, ChatCircleDotsIcon, DotsThreeIcon, KanbanIcon } from "@phosphor-icons/react/ssr";
import { proposalOf, TEAM_STAGE_KEY, type RemarketingRule } from "@onejur/rules/remarketing";
import Link from "next/link";
import { MonthSelect, RemarketingRulePanel } from "../../../../../domains/marketing/client.ts";
import {
  amountWords,
  funnelHref,
  marketingHas,
  marketingIslandWords,
  marketingRefusal,
  marketingWords as t,
  monthName,
  readRemarketing,
  recentMonths,
  remarketingAddressOf,
  remarketingHref,
  remarketingLine,
  remarketingLineWords,
  ruleOfStage,
  stepsWords,
  type RemarketingAddress,
  type RemarketingPageRead,
  type RemarketingStageRead,
} from "../../../../../domains/marketing/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { MarketingTabs } from "../marketing-tabs.tsx";
import { saveRuleAction, stopRemarketingAction } from "./actions.ts";

export const metadata = { title: t("rmk.title") };

const RULE_HEADS = ["rule.", "panel.close", "error."];
const STOP_ERRORS = ["nothing_to_stop", "not_allowed", "card_not_found", "failed"];

/** A key built from data, said by the catalog; nothing when it has none. */
const say = (key: string, values?: Readonly<Record<string, string | number>>) =>
  marketingHas(key) ? t(key, values) : "";

/** Today's day in Brasília, yyyy-mm-dd: the months a person picks count back from it. */
const brasiliaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** A rule in words: how many messages and after how long, then what follows the last. */
function ruleWords(rule: RemarketingRule): { steps: string; after: string } {
  const list = stepsWords(rule.steps, say);
  return {
    steps:
      rule.steps.length === 1 ? t("rules.steps_one", { list }) : t("rules.steps", { count: rule.steps.length, list }),
    after:
      rule.loseAfter !== null
        ? t("rules.lose", { reason: rule.loseReason ?? "", after: amountWords(rule.loseAfter, say) })
        : t("rules.keep"),
  };
}

function Filters({ address, page }: { address: RemarketingAddress; page: RemarketingPageRead }) {
  const shown = page.month.slice(0, 7);
  const months = recentMonths(brasiliaToday(), 12);
  const current = months[0] ?? shown;
  if (!months.includes(shown)) months.push(shown);
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <nav aria-label={t("areas.label")} className="flex flex-wrap items-center gap-2">
        {page.areas.map((area) => {
          const chosen = area.id === page.area?.id;
          return (
            <Link
              key={area.id}
              href={remarketingHref(address, { area: area.id, stage: null })}
              aria-current={chosen ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold no-underline",
                chosen ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100 text-text-primary",
              )}
            >
              {area.name}
            </Link>
          );
        })}
      </nav>
      <MonthSelect
        label={t("month.label")}
        value={shown}
        months={months.map((month) => ({
          value: month,
          label: monthName(month),
          href: remarketingHref(address, { month: month === current ? null : month, stage: null }),
        }))}
      />
    </div>
  );
}

function Numbers({ page }: { page: RemarketingPageRead }) {
  const n = page.numbers;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <NumberCard
        title={t("numbers.sent")}
        value={n.sent === 0 ? t("numbers.sent_none", { month: monthName(page.month) }) : n.sent}
        line={
          n.sent === 0
            ? undefined
            : n.people === 1
              ? t("numbers.sent_line_one")
              : t("numbers.sent_line", { count: n.people })
        }
      />
      <NumberCard
        title={t("numbers.answered")}
        value={
          n.people === 0
            ? t("numbers.answered_none")
            : t("numbers.answered_value", { part: n.answered, whole: n.people })
        }
        line={t("numbers.answered_line")}
      />
      <NumberCard title={t("numbers.silence")} value={n.lost} line={t("numbers.silence_line")} />
    </div>
  );
}

/** One stage's rule in words, its state on the right and, for who decides for the firm, the way to change it. */
function StageRow({
  stage,
  page,
  address,
  decides,
}: {
  stage: RemarketingStageRead;
  page: RemarketingPageRead;
  address: RemarketingAddress;
  decides: boolean;
}) {
  const team = stage.key === TEAM_STAGE_KEY;
  const rule = ruleOfStage(stage, page.proposal);
  const words = ruleWords(rule);
  const whose = rule.custom
    ? stage.by
      ? t("rules.custom", { who: stage.by })
      : t("rules.custom_none")
    : stage.proposed && rule.enabled
      ? t("rules.proposal")
      : null;
  const live =
    stage.live === 0 ? null : stage.live === 1 ? t("rules.live_one") : t("rules.live", { count: stage.live });
  const small = [whose, live].filter(Boolean).join(" · ");
  return (
    <li className="border-grey-100 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-t py-3 first:border-t-0">
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
        <span className="text-text-primary font-semibold">{stage.name}</span>
        {team ? (
          <span className="text-text-secondary-dark text-sm">{t("rules.team")}</span>
        ) : rule.enabled ? (
          <>
            <span className="text-text-secondary-dark text-sm">{words.steps}</span>
            <span className="text-text-secondary-dark text-sm">{words.after}</span>
          </>
        ) : null}
        {small ? <span className="text-text-muted text-xs">{small}</span> : null}
      </div>
      {team ? null : (
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <Chip tone={rule.enabled ? "success" : "neutral"}>{rule.enabled ? t("rules.on") : t("rules.off")}</Chip>
          {decides ? (
            <ButtonLink
              href={remarketingHref(address, { stage: stage.id })}
              variant="text"
              size="sm"
              scroll={false}
              aria-label={t("rules.change_label", { stage: stage.name })}
            >
              {rule.enabled ? t("rules.change") : t("rules.turn_on")}
            </ButtonLink>
          ) : null}
        </span>
      )}
    </li>
  );
}

/** Who is in remarketing now, the next to change first: the card on the Funil by its name, the line on the right. */
function Live({ page, address, acts }: { page: RemarketingPageRead; address: RemarketingAddress; acts: boolean }) {
  const now = new Date();
  const actsWords: ActsWords = {
    back: t("act.back"),
    confirm: t("act.stop_confirm"),
    save: t("act.stop_confirm"),
    working: t("act.working"),
    failed: t("error.failed"),
    errors: Object.fromEntries(STOP_ERRORS.map((code) => [code, marketingRefusal(code)])),
  };
  const more =
    page.live_count > page.live.length ? t("live.more", { shown: page.live.length, count: page.live_count }) : null;
  return (
    <Card>
      <CardTitle icon={<ChatCircleDotsIcon size={22} aria-hidden />} aside={more}>
        {t("live.title")}
      </CardTitle>
      {page.live.length === 0 ? (
        <EmptyState icon={<ChatCircleDotsIcon size={32} />} title={t("live.empty_title")} line={t("live.empty_line")} />
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {page.live.map((card) => {
            const name = card.name ?? (card.wa_end ? t("card.unnamed", { end: card.wa_end }) : t("card.no_name"));
            const line = remarketingLineWords(remarketingLine(card.followup, now, true), say);
            const menu = [
              ...(card.conversation_id
                ? [
                    {
                      key: `c-${card.id}`,
                      label: t("live.conversation"),
                      href: `/atendimento?c=${card.conversation_id}`,
                    },
                  ]
                : []),
              ...(acts && card.followup?.stoppable
                ? [
                    {
                      key: `stop-${card.id}`,
                      label: t("act.stop"),
                      title: t("act.stop_title", { name }),
                      line: t("act.stop_line", { name }),
                      confirm: t("act.stop_confirm"),
                      run: stopRemarketingAction.bind(null, card.id),
                    },
                  ]
                : []),
            ];
            return (
              <li
                key={card.id}
                className="border-grey-100 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t py-3 first:border-t-0"
              >
                <span className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                  <Link
                    className="text-text-primary min-w-0 font-semibold"
                    href={funnelHref(
                      { area: address.area, month: null, card: null, stages: false },
                      { area: page.area?.id ?? null, card: card.id },
                    )}
                  >
                    {name}
                  </Link>
                  <span className="text-text-muted text-xs">{card.stage}</span>
                </span>
                <span className="ml-auto flex items-center gap-1">
                  {line ? <span className="text-text-secondary-dark text-sm sm:text-right">{line}</span> : null}
                  <ActsMenu
                    label={t("live.acts", { name })}
                    icon={<DotsThreeIcon size={22} aria-hidden />}
                    acts={menu}
                    words={actsWords}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export default async function RemarketingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const address = remarketingAddressOf(await searchParams);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readRemarketing(claims, address.area, address.month).catch(() => null);
  const header = <PageHeader title={t("rmk.title")} hint={t("rmk.hint")} aside={<LiveLine words={liveWords()} />} />;
  const tabs = <MarketingTabs current="remarketing" area={address.area} month={address.month} />;
  if (!read?.viewer.ok || !read.page) {
    return (
      <>
        {header}
        {tabs}
        <CardFailed what={t("rmk.what")} />
      </>
    );
  }
  const page = read.page;
  const area = page.area;
  const readOnly = Boolean(read.viewer.visit);
  const decides = page.may.rules && !readOnly;

  if (!area) {
    return (
      <>
        {header}
        {tabs}
        <Card>
          <EmptyState
            icon={<KanbanIcon size={32} />}
            title={t("empty.areas_title")}
            line={t("empty.areas_line")}
            action={
              <ButtonLink href="/settings/roteiros" variant="outline" size="sm">
                {t("empty.areas_action")}
              </ButtonLink>
            }
          />
        </Card>
        <LiveTopics topics={["funil"]} />
      </>
    );
  }

  const rules = page.stages.map((stage) => ({ stage, rule: ruleOfStage(stage, page.proposal) }));
  const anyOn = rules.some(({ stage, rule }) => stage.key !== TEAM_STAGE_KEY && rule.enabled);
  const open = address.stage ? rules.find(({ stage }) => stage.id === address.stage) : undefined;
  const proposal = proposalOf(page.proposal);
  const proposalRule: RemarketingRule = {
    enabled: true,
    steps: [...proposal.steps],
    loseAfter: proposal.loseAfter,
    loseReason: proposal.loseReason,
  };
  const proposalWords = ruleWords(proposalRule);

  return (
    <>
      {header}
      {tabs}
      <Filters address={address} page={page} />
      {anyOn && page.approval ? (
        <Notice tone="warning">
          {t("window.approval")}{" "}
          {decides ? (
            <Link className="text-primary font-semibold" href="/settings/autonomia">
              {t("window.approval_link")}
            </Link>
          ) : null}
        </Notice>
      ) : null}
      {anyOn && page.number === null ? (
        <Notice tone="warning">
          {t("window.no_number")}{" "}
          {decides ? (
            <Link className="text-primary font-semibold" href="/settings/conexoes">
              {t("window.no_number_link")}
            </Link>
          ) : null}
        </Notice>
      ) : null}
      <Numbers page={page} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<ArrowsClockwiseIcon size={22} aria-hidden />} hint={t("rules.hint")}>
            {t("rules.title", { area: area.name })}
          </CardTitle>
          <ul className="m-0 flex list-none flex-col p-0">
            {page.stages.map((stage) => (
              <StageRow key={stage.id} stage={stage} page={page} address={address} decides={decides} />
            ))}
          </ul>
          <p className="text-text-muted text-xs">{t("window.line")}</p>
        </Card>
        <Live page={page} address={address} acts={page.may.act && !readOnly} />
      </div>
      {open && decides && open.stage.key !== TEAM_STAGE_KEY ? (
        <RemarketingRulePanel
          stage={{ id: open.stage.id, name: open.stage.name }}
          rule={open.rule}
          custom={open.rule.custom}
          proposed={open.stage.proposed}
          proposal={{ rule: proposalRule, words: `${proposalWords.steps} · ${proposalWords.after}` }}
          reasons={[...page.reasons, ...page.firm_reasons.map((reason) => reason.name)]}
          closeHref={remarketingHref(address, { stage: null })}
          save={saveRuleAction}
          words={marketingIslandWords(RULE_HEADS)}
        />
      ) : null}
      <LiveTopics topics={["funil"]} />
    </>
  );
}
