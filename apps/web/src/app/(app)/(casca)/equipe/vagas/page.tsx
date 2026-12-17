// The firm's vacancies (parity TR-067, TR-068, TR-070, TR-071): to who manages the firm and the partners every vacancy,
// to each interviewer only theirs. The vacancies in a row (the open ones first), the chosen one (`?vaga=`) with its
// criteria and what the rule vaga-v1 said of each, its public link while open, its bond, cost centre and interviewers;
// its candidates on the kit's Board in the order they arrived, each with OneJur's reading of the résumé and each
// criterion's mark by its number, moved only by a person; "Não seguiram" apart; and the talent bank, to who manages
// the selection. A failed read says so with a retry, never an empty list.
import {
  ArchiveIcon,
  BriefcaseIcon,
  DotsThreeVerticalIcon,
  LockSimpleIcon,
  PlusIcon,
  UserPlusIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import { CANDIDATE_STAGES } from "@onejur/rules/vaga";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  vacancyBondWord,
  candidatesBoardWords,
  factorWords,
  readHiring,
  readingCodeWord,
  sourceWord,
  stageWord,
  t,
  vagasRefusals,
  type BankRow,
  type HiringRead,
  type VacancyRow,
} from "../../../../../domains/equipe/index.ts";
import { CandidatesBoard, VacancyLink } from "../../../../../domains/equipe/client.vagas.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims, requestOrigin } from "../../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { shownDay } from "../../../../../ui/time.ts";
import type { Tone } from "../../../../../ui/tone.ts";
import { EquipeTabs } from "../equipe-tabs.tsx";
import {
  bringFromBankAction,
  closeVacancyAction,
  leaveBankAction,
  moveCandidateAction,
  publishVacancyAction,
} from "./actions.ts";

export const metadata = { title: t("vagas.title") };

const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const STATUS_TONE: Record<VacancyRow["status"], Tone> = { open: "success", draft: "warning", closed: "neutral" };

function actsWords(): ActsWords {
  return {
    back: t("vagas.back"),
    confirm: t("vagas.confirm"),
    save: t("vagas.confirm"),
    working: t("vagas.working"),
    failed: t("error.failed"),
    errors: vagasRefusals(),
  };
}

function counts(v: VacancyRow): string {
  const parts: string[] = [];
  if (v.in_course > 0) {
    parts.push(v.in_course === 1 ? t("vagas.count.in_course_one") : t("vagas.count.in_course", { count: v.in_course }));
  }
  if (v.waiting > 0) {
    parts.push(v.waiting === 1 ? t("vagas.count.waiting_one") : t("vagas.count.waiting", { count: v.waiting }));
  }
  if (v.hired > 0) parts.push(v.hired === 1 ? t("vagas.count.hired_one") : t("vagas.count.hired", { count: v.hired }));
  return parts.length > 0 ? parts.join(" · ") : t("vagas.count.none");
}

/** The vacancies in a row, each opening its board: the state in a word and a dot, and what its board holds. */
function Chooser({ vacancies, chosen }: { vacancies: VacancyRow[]; chosen: string | null }) {
  if (vacancies.length < 2) return null;
  return (
    <nav aria-label={t("vagas.choose")}>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {vacancies.map((v) => (
          <li key={v.id}>
            <Link
              href={`/equipe/vagas?vaga=${v.id}`}
              aria-current={v.id === chosen ? "page" : undefined}
              className={cn(
                "bg-background-paper flex h-full flex-col gap-1.5 rounded-xl border p-4 no-underline",
                v.id === chosen ? "border-primary" : "border-grey-100 hover:border-grey-200",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="text-text-primary min-w-0 font-semibold break-words">{v.title}</span>
                <Chip tone={STATUS_TONE[v.status]}>{t(`vagas.status.${v.status}`)}</Chip>
              </span>
              <span className="text-text-muted text-sm">{counts(v)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function vacancyActs(v: VacancyRow): MenuAct[] {
  const acts: MenuAct[] = [];
  if (v.status === "draft") {
    acts.push({
      key: "publish",
      label: t("vagas.publish"),
      title: t("vagas.publish_title", { title: v.title }),
      line: t("vagas.publish_line"),
      confirm: t("vagas.publish"),
      run: publishVacancyAction.bind(null, v.id),
    });
  }
  if (v.status !== "closed") {
    acts.push({
      key: "close",
      label: t("vagas.close"),
      title: t("vagas.close_title", { title: v.title }),
      line: t("vagas.close_line"),
      confirm: t("vagas.close"),
      run: closeVacancyAction.bind(null, v.id),
    });
  }
  return acts;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-text-muted text-xs font-semibold">{label}</dt>
      <dd className="text-text-primary m-0 text-sm">{children}</dd>
    </div>
  );
}

async function VacancyCard({ v, read }: { v: VacancyRow; read: HiringRead }) {
  const manages = read.seen.manages;
  const flagged = v.criteria.filter((c) => c.factor !== null);
  const factors = factorWords();
  const center = v.cost_center_id ? read.choices.costCenters.find((c) => c.id === v.cost_center_id)?.name : null;
  const link = v.token ? `${await requestOrigin()}/vaga/${v.token}` : null;
  const all = manages ? vacancyActs(v) : [];
  // A draft's one next step is publishing it, a button in sight (never only in the menu); a draft whose criteria the
  // rule flags never opens, so it offers none.
  const publish = flagged.length === 0 ? all.find((act) => act.key === "publish") : undefined;
  const acts = all.filter((act) => act.key !== "publish");
  return (
    <Card>
      <CardTitle
        icon={<BriefcaseIcon size={22} aria-hidden />}
        aside={
          <span className="flex items-center gap-2">
            <Chip tone={STATUS_TONE[v.status]}>{t(`vagas.status.${v.status}`)}</Chip>
            {acts.length > 0 ? (
              <ActsMenu label={t("vagas.acts", { title: v.title })} icon={MENU} acts={acts} words={actsWords()} />
            ) : null}
          </span>
        }
      >
        {v.title}
      </CardTitle>
      {v.status === "draft" ? (
        <Notice tone={flagged.length > 0 ? "warning" : "info"}>
          {flagged.length > 0 ? t("vagas.protected_line") : t("vagas.draft_line")}
        </Notice>
      ) : null}
      {/* A fact the vacancy has no value for hides its line, never a placeholder. */}
      <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {v.opened_at ? (
          <Fact label={t(v.closed_at ? "vagas.facts.closed_on" : "vagas.facts.opened_on")}>
            {shownDay(v.closed_at ?? v.opened_at)}
          </Fact>
        ) : null}
        <Fact label={t("vagas.facts.interviewers")}>
          {v.interviewers.length > 0
            ? v.interviewers.map((i) => i.name ?? t("vagas.event.someone")).join(", ")
            : t("vagas.facts.nobody")}
        </Fact>
        {v.bond ? <Fact label={t("vagas.facts.bond")}>{vacancyBondWord(v.bond)}</Fact> : null}
        {manages && center ? <Fact label={t("vagas.facts.cost_center")}>{center}</Fact> : null}
      </dl>
      {v.about ? <p className="text-text-secondary-dark m-0 text-sm whitespace-pre-line">{v.about}</p> : null}
      <div className="flex flex-col gap-2">
        <CardTitle level={3} hint={t("vagas.criteria_hint")}>
          {t("vagas.criteria")}
        </CardTitle>
        {v.criteria.length === 0 ? (
          <div className="flex flex-col items-start gap-1">
            <p className="text-text-secondary-dark m-0 text-sm">{t("vagas.criteria_none")}</p>
            {manages && v.status === "draft" ? (
              <ButtonLink href={`/equipe/vagas/${v.id}/editar`} variant="text" size="sm">
                {t("vagas.criteria_write")}
              </ButtonLink>
            ) : null}
          </div>
        ) : (
          <ol className="m-0 flex flex-col gap-1.5 pl-5">
            {v.criteria.map((c) => (
              <li key={c.id} className="text-text-primary text-sm">
                {c.text}
                {c.factor && v.status === "draft" ? (
                  <span className="text-text-secondary-dark mt-0.5 flex items-center gap-1.5 text-xs">
                    <span aria-hidden className="bg-warning size-2 shrink-0 rounded-full" />
                    {factors[c.factor] ?? t("vagas.protected_line")}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
      {link ? (
        <div className="flex flex-col gap-2">
          <CardTitle level={3} hint={t("vagas.link_hint")}>
            {t("vagas.link")}
          </CardTitle>
          <VacancyLink link={link} words={{ copy: t("vagas.link_copy"), copied: t("vagas.link_copied") }} />
        </div>
      ) : null}
      {manages && v.status !== "closed" ? (
        <div className="flex flex-wrap items-center gap-2">
          {publish ? <ConfirmButton act={publish} variant="primary" words={actsWords()} /> : null}
          <ButtonLink href={`/equipe/vagas/${v.id}/editar`} variant="outline">
            {t("vagas.edit")}
          </ButtonLink>
        </div>
      ) : null}
    </Card>
  );
}

function BoardCard({ v, read }: { v: VacancyRow; read: HiringRead }) {
  const onBoard = read.candidates.filter((c) => !c.not_followed);
  const notFollowed = read.candidates.filter((c) => c.not_followed);
  // One more candidate is added at the card's foot, by a text button with a plus: the top of the card is for acts on
  // the whole vacancy.
  const add =
    read.seen.manages && v.status === "open" ? (
      <ButtonLink href={`/equipe/vagas/${v.id}/adicionar`} size="sm" variant="text" className="self-start">
        <PlusIcon size={16} aria-hidden />
        {t("vagas.add")}
      </ButtonLink>
    ) : null;
  return (
    <Card>
      <CardTitle icon={<UsersThreeIcon size={22} aria-hidden />} hint={t("vagas.board_hint")}>
        {t("vagas.board")}
      </CardTitle>
      {onBoard.length === 0 ? (
        <EmptyState
          className="py-4"
          icon={<UserPlusIcon size={36} aria-hidden />}
          title={t("vagas.board_empty_title")}
          line={
            v.status === "draft"
              ? t("vagas.draft_line")
              : v.status === "closed"
                ? t("vagas.board_closed_line")
                : t("vagas.board_empty_line")
          }
        />
      ) : (
        <CandidatesBoard
          label={t("vagas.board_label", { title: v.title })}
          columns={CANDIDATE_STAGES.map((stage) => ({ key: stage, title: stageWord(stage) }))}
          cards={onBoard.map((c) => ({
            id: c.id,
            column: c.stage,
            label: c.name,
            name: c.name,
            source: sourceWord(c.source),
            reading: c.reading,
            failed: readingCodeWord(c.reading_code),
            bank: c.bank,
            comments: c.comments,
            marks: c.marks.map((m) => ({ position: m.position, state: m.state })),
          }))}
          move={v.status === "open" ? moveCandidateAction : undefined}
          words={candidatesBoardWords()}
        />
      )}
      {notFollowed.length > 0 ? (
        <div className="flex flex-col gap-2">
          <CardTitle level={3} hint={t("vagas.not_followed_hint")} aside={String(notFollowed.length)}>
            {t("vagas.not_followed")}
          </CardTitle>
          <ul className="m-0 flex list-none flex-col p-0">
            {notFollowed.map((c) => (
              <li key={c.id} className="border-grey-100 border-t py-2 first:border-t-0">
                <Link href={`/equipe/vagas/candidato/${c.id}`} className="text-text-primary text-sm font-semibold">
                  {c.name}
                </Link>
                <span className="text-text-muted ml-2 text-xs">{stageWord(c.stage)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {add}
    </Card>
  );
}

function bankActs(row: BankRow, open: VacancyRow | null): MenuAct[] {
  const acts: MenuAct[] = [];
  if (open) {
    acts.push({
      key: "bring",
      label: t("vagas.bank.bring"),
      title: t("vagas.bank.bring_title", { name: row.name, title: open.title }),
      line: t("vagas.bank.bring_line"),
      confirm: t("vagas.bank.bring"),
      run: bringFromBankAction.bind(null, open.id, row.id),
    });
  }
  acts.push({
    key: "leave",
    label: t("vagas.bank.leave"),
    title: t("vagas.bank.leave_title", { name: row.name }),
    line: t("vagas.bank.leave_line"),
    confirm: t("vagas.bank.leave"),
    run: leaveBankAction.bind(null, row.id),
  });
  return acts;
}

function BankCard({ read }: { read: HiringRead }) {
  if (!read.seen.manages) return null;
  const open = read.chosen?.status === "open" ? read.chosen : null;
  return (
    <Card>
      <CardTitle
        icon={<ArchiveIcon size={22} aria-hidden />}
        hint={t("vagas.bank.hint")}
        aside={read.bank.length > 0 ? String(read.bank.length) : undefined}
      >
        {t("vagas.bank.title")}
      </CardTitle>
      {read.bank.length === 0 ? (
        <EmptyState
          className="py-2"
          icon={<UserPlusIcon size={32} aria-hidden />}
          title={t("vagas.bank.empty")}
          line={t("vagas.bank.empty_line")}
        />
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {read.bank.map((row) => (
            <li
              key={row.id}
              className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-text-primary truncate font-semibold">{row.name}</span>
                <span className="text-text-muted text-xs">
                  {[
                    row.vacancy_title ? t("vagas.bank.from", { title: row.vacancy_title }) : null,
                    t("vagas.bank.agreed", { day: shownDay(row.agreed_at) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <ActsMenu
                label={t("vagas.bank.acts", { name: row.name })}
                icon={MENU}
                acts={bankActs(row, open)}
                words={actsWords()}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default async function VacanciesPage({ searchParams }: { searchParams: Promise<{ vaga?: string }> }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const { vaga } = await searchParams;
  const read = await readHiring(claims, typeof vaga === "string" ? vaga : null).catch(() => null);
  const header = (
    <PageHeader title={t("vagas.title")} hint={t("vagas.hint")} aside={<LiveLine words={liveWords()} />} />
  );
  // "Nova vaga" sits in the header beside the page's title, once there is a list it adds to.
  const headerWithNew = (
    <PageHeader
      title={t("vagas.title")}
      hint={t("vagas.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          <ButtonLink href="/equipe/vagas/nova">{t("vagas.new")}</ButtonLink>
        </>
      }
    />
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("vagas.what")} />
      </>
    );
  }
  const manages = read.seen.manages;
  if (!manages && read.vacancies.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<LockSimpleIcon size={40} aria-hidden />}
          title={read.seen.interviews > 0 ? t("vagas.empty_interviewer") : t("vagas.not_allowed_title")}
          line={read.seen.interviews > 0 ? undefined : t("vagas.not_allowed_line")}
        />
      </>
    );
  }
  const chosen = read.chosen;
  return (
    <>
      {manages && read.vacancies.length > 0 ? headerWithNew : header}
      <EquipeTabs current="vagas" frame={read.frame} vagas />
      {read.vacancies.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BriefcaseIcon size={40} aria-hidden />}
            title={t("vagas.empty_title")}
            line={t("vagas.empty_line")}
            action={
              <ButtonLink href="/equipe/vagas/nova" variant="outline" className="self-start">
                {t("vagas.new")}
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <>
          <Chooser vacancies={read.vacancies} chosen={chosen?.id ?? null} />
          {chosen ? (
            // The board takes the page's width: its columns side by side need it more than the vacancy's facts do.
            <div className="flex min-w-0 flex-col gap-6">
              <VacancyCard v={chosen} read={read} />
              <BoardCard v={chosen} read={read} />
              <BankCard read={read} />
            </div>
          ) : null}
        </>
      )}
      <LiveTopics topics={["equipe"]} />
    </>
  );
}
