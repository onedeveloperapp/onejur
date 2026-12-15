// The hiring's panels (parity TR-067, TR-070, TR-071), each shown over /equipe/vagas by the drawer and by its own
// address: the vacancy written or changed, a candidate added, and a candidate's panel with their résumé, OneJur's
// reading of each criterion with its excerpt (said as OneJur's, which may err), the comments, the history and the acts
// of who sees the vacancy. Each reads on the server when it opens, never by a server action.
import { ArchiveIcon, ChatCircleTextIcon, ClockCounterClockwiseIcon, ListChecksIcon } from "@phosphor-icons/react/ssr";
import { CANDIDATE_STAGES } from "@onejur/rules/vaga";
import {
  addCandidateWords,
  candidateActWords,
  eventWord,
  markWord,
  readCandidate,
  readHiring,
  readingCodeWord,
  readingWord,
  sourceWord,
  stageWord,
  t,
  vacancyFormWords,
  vagasRefusals,
  type CandidateDetail,
} from "../../../../../domains/equipe/index.ts";
import {
  AddCandidateForm,
  CommentForm,
  MarkCorrect,
  MoveForm,
  VacancyForm,
} from "../../../../../domains/equipe/client.vagas.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { shownDay } from "../../../../../ui/time.ts";
import type { Tone } from "../../../../../ui/tone.ts";
import {
  addCandidateAction,
  commentAction,
  correctMarkAction,
  moveFormAction,
  notFollowedAction,
  saveVacancyAction,
  startResumeAction,
} from "./actions.ts";

const FLAT = "border-0 p-0";

function NotAllowed() {
  return <p className="text-text-muted m-0 text-sm">{t("vagas.not_allowed_line")}</p>;
}

/** The vacancy's panel: a new one, or the one `id` names while it is not closed. */
export async function VacancyBody({ id }: { id: string | null }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readHiring(claims, id).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("vagas.form.what")} className={FLAT} />;
  if (read.seen.manages === false) return <NotAllowed />;
  const v = id ? read.vacancies.find((x) => x.id === id) : null;
  if (id && (!v || v.status === "closed")) {
    return <p className="text-text-muted m-0 text-sm">{vagasRefusals()[v ? "vacancy_closed" : "not_found"]}</p>;
  }
  return (
    <VacancyForm
      initial={{
        id: v?.id ?? null,
        status: v?.status ?? "draft",
        title: v?.title ?? "",
        bond: v?.bond ?? null,
        cost_center_id: v?.cost_center_id ?? null,
        about: v?.about ?? "",
        criteria: v?.criteria.map((c) => c.text) ?? [],
        interviewers: v?.interviewers.map((i) => i.id) ?? [],
      }}
      people={read.choices.people}
      costCenters={read.choices.costCenters}
      save={saveVacancyAction}
      words={vacancyFormWords()}
    />
  );
}

/** A candidate added to an open vacancy by who manages the selection. */
export async function AddCandidateBody({ id }: { id: string }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readHiring(claims, id).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("vagas.what")} className={FLAT} />;
  if (read.seen.manages === false) return <NotAllowed />;
  const v = read.vacancies.find((x) => x.id === id);
  if (!v || v.status !== "open") return <p className="text-text-muted m-0 text-sm">{t("vagas.add.not_open")}</p>;
  return (
    <AddCandidateForm
      vacancy={v.id}
      bank={read.bank.map((b) => ({ id: b.id, name: b.name }))}
      actions={{ start: startResumeAction, add: addCandidateAction.bind(null, v.id) }}
      words={addCandidateWords()}
    />
  );
}

const MARK_TONE: Record<CandidateDetail["marks"][number]["state"], Tone> = {
  met: "success",
  unmet: "neutral",
  unknown: "info",
};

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

function Reading({ c }: { c: CandidateDetail }) {
  const words = candidateActWords();
  const open = c.vacancy_status === "open";
  if (c.reading === "none") return <p className="text-text-muted m-0 text-sm">{t("vagas.candidate.marks_none")}</p>;
  if (c.reading === "waiting") {
    return (
      <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
        <span aria-hidden className="bg-primary size-2.5 shrink-0 animate-pulse rounded-full" />
        {t("vagas.candidate.marks_waiting")}
      </p>
    );
  }
  if (c.reading === "failed") {
    return (
      <Notice tone="warning">
        {[readingWord("failed"), readingCodeWord(c.reading_code)].filter(Boolean).join(". ")}
      </Notice>
    );
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-3 p-0">
      {c.marks.map((m) => (
        <li key={m.id} className="border-grey-100 flex flex-col gap-1.5 border-t pt-3 first:border-t-0 first:pt-0">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-text-primary text-sm font-semibold">
              {m.position}. {m.criterion}
            </span>
            <Chip tone={MARK_TONE[m.state]}>{markWord(m.state)}</Chip>
          </span>
          {m.excerpt ? (
            <span className="text-text-secondary-dark text-sm">
              {t("vagas.candidate.excerpt", { excerpt: m.excerpt })}
            </span>
          ) : null}
          {!m.by_one && m.reason ? (
            <span className="text-text-muted text-xs">
              {m.by
                ? t("vagas.candidate.corrected", { name: m.by, reason: m.reason })
                : t("vagas.candidate.corrected_someone", { reason: m.reason })}
            </span>
          ) : null}
          {open ? <MarkCorrect mark={m.id} state={m.state} correct={correctMarkAction} words={words} /> : null}
        </li>
      ))}
    </ol>
  );
}

/** A candidate's panel, for who sees their vacancy. */
export async function CandidateBody({ id }: { id: string }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readCandidate(claims, id).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("vagas.candidate.what")} className={FLAT} />;
  const c = read.candidate;
  if (!c) {
    return (
      <EmptyState
        className="py-4"
        icon={<ArchiveIcon size={36} aria-hidden />}
        title={t("vagas.candidate.not_found_title")}
        line={t("vagas.candidate.not_found_line")}
      />
    );
  }
  const words = candidateActWords();
  const open = c.vacancy_status === "open";
  const facts: { label: string; value: string }[] = [
    { label: t("vagas.candidate.vacancy"), value: c.vacancy_title ?? "" },
    { label: t("vagas.candidate.stage"), value: stageWord(c.stage) },
    { label: t("vagas.candidate.source"), value: sourceWord(c.source) },
    { label: t("vagas.candidate.arrived"), value: shownDay(c.created_at) },
    { label: t("vagas.candidate.email"), value: c.email ?? "" },
    { label: t("vagas.candidate.phone"), value: c.phone ?? "" },
  ].filter((f) => f.value !== "");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-text-primary text-xl font-extrabold break-words">{c.name}</span>
          {c.not_followed_at ? (
            <span className="text-text-muted text-sm">
              {t("vagas.candidate.not_followed_said", { day: shownDay(c.not_followed_at) })}
            </span>
          ) : null}
        </div>
        {open && !c.not_followed_at ? (
          <ConfirmButton
            act={{
              key: "not_followed",
              label: t("vagas.candidate.not_followed_act"),
              title: t("vagas.candidate.not_followed_title", { name: c.name }),
              line: t("vagas.candidate.not_followed_line"),
              confirm: t("vagas.candidate.not_followed_act"),
              run: notFollowedAction.bind(null, c.id),
            }}
            words={actsWords()}
          />
        ) : null}
      </div>
      <dl className="m-0 grid gap-3 sm:grid-cols-2">
        {facts.map((f) => (
          <div key={f.label} className="flex flex-col gap-0.5">
            <dt className="text-text-muted text-xs font-semibold">{f.label}</dt>
            <dd className="text-text-primary m-0 text-sm break-words">{f.value}</dd>
          </div>
        ))}
      </dl>
      {c.resume_file_id ? (
        <a
          href={`/api/arquivos/${c.resume_file_id}`}
          target="_blank"
          rel="noreferrer"
          className="text-primary self-start text-sm font-semibold"
        >
          {t("vagas.candidate.resume")}
        </a>
      ) : null}
      {open ? (
        <MoveForm
          candidate={c.id}
          stage={c.stage}
          back={c.not_followed_at !== null}
          stages={CANDIDATE_STAGES.map((s) => ({ value: s, label: stageWord(s) }))}
          move={moveFormAction}
          words={words}
        />
      ) : null}
      <section className="flex flex-col gap-3">
        <CardTitle level={3} icon={<ListChecksIcon size={20} aria-hidden />} hint={t("vagas.candidate.marks_hint")}>
          {t("vagas.candidate.marks")}
        </CardTitle>
        <Reading c={c} />
      </section>
      <section className="flex flex-col gap-2">
        <p className="text-text-secondary-dark m-0 text-sm">
          {c.bank_agreed_at
            ? c.bank_left_at
              ? t("vagas.candidate.bank_left", { day: shownDay(c.bank_left_at) })
              : t("vagas.candidate.bank_agreed", { day: shownDay(c.bank_agreed_at) })
            : t("vagas.candidate.bank_none")}
        </p>
        {c.bank_text ? (
          <details className="text-text-muted text-xs">
            <summary className="cursor-pointer">{t("vagas.candidate.bank_text")}</summary>
            <span className="mt-1 block">{c.bank_text}</span>
          </details>
        ) : null}
      </section>
      <section className="flex flex-col gap-3">
        <CardTitle
          level={3}
          icon={<ChatCircleTextIcon size={20} aria-hidden />}
          aside={c.comments.length > 0 ? String(c.comments.length) : undefined}
        >
          {t("vagas.candidate.comments")}
        </CardTitle>
        {c.comments.length === 0 ? (
          <p className="text-text-muted m-0 text-sm">{t("vagas.candidate.no_comments")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {c.comments.map((k) => (
              <li key={k.id} className="flex flex-col gap-0.5">
                <span className="text-text-primary text-sm whitespace-pre-line">{k.body}</span>
                <span className="text-text-muted text-xs">
                  {t("vagas.candidate.comment_by", {
                    name: k.author ?? t("vagas.event.someone"),
                    day: shownDay(k.at),
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <CommentForm candidate={c.id} comment={commentAction} words={words} />
      </section>
      <section className="flex flex-col gap-3">
        <CardTitle level={3} icon={<ClockCounterClockwiseIcon size={20} aria-hidden />}>
          {t("vagas.candidate.history")}
        </CardTitle>
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {c.events.map((e, index) => (
            <li key={index} className="flex flex-col">
              <span className="text-text-primary text-sm">{eventWord(e)}</span>
              <span className="text-text-muted text-xs">{shownDay(e.at)}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
