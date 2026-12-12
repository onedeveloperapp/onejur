// The process notices of the case to its clients (parity AT-058; D55): what OneJur told whom, when and how it stands
// at the vendor, with its words; and what it still owes, when it goes or what holds it, said where it is solved (the
// person's WhatsApp, SAIR, the firm's number, the window); and who of the case is told, with the way to stop the notices
// or take them back when the client asks the firm, so the card stands whenever the case has somebody to tell. Its own
// read: when it fails, only this card says so.
import { BellRingingIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  atendimentoHas as has,
  atendimentoRefusals,
  atendimentoWhen as when,
  atendimentoWords as t,
  readCaseNotices,
} from "../../../../../domains/atendimento/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { stopNoticesAction } from "./actions.ts";

const STATE_TONE: Record<string, Tone> = {
  queued: "primary",
  sending: "primary",
  sent: "success",
  delivered: "success",
  read: "success",
  failed: "error",
  unconfirmed: "warning",
};

const kindWords = (kind: string) => {
  const key = `notices.kind.${kind}`;
  return has(key) ? t(key) : t("notices.kind.other");
};

const stateWords = (state: string) => {
  const key = `inbox.state.${state}`;
  return has(key) ? t(key) : t("inbox.state.queued");
};

/** Where what holds a notice is solved, when it is a place of the firm's. */
const BLOCKER_PLACE: Record<string, string> = {
  no_number: "/settings/conexoes",
  risk_not_accepted: "/settings/conexoes",
};

export async function NoticesCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCaseNotices(claims, caseId).catch(() => undefined);
  if (read === undefined) return <CardFailed title={t("notices.title")} what={t("notices.what")} />;
  if (read === null || (read.sent.length === 0 && read.due.length === 0 && read.people.length === 0)) return null;
  const acts = {
    back: t("notices.back"),
    confirm: t("notices.confirm"),
    save: t("notices.confirm"),
    working: t("notices.working"),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["no_phone", "person_not_found"]),
  };
  return (
    <Card id="avisos">
      <CardTitle icon={<BellRingingIcon size={22} aria-hidden />} hint={t("notices.hint")}>
        {t("notices.title")}
      </CardTitle>
      {read.due.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {read.due.map((due, index) => {
            const place = due.blocker ? BLOCKER_PLACE[due.blocker] : undefined;
            const blockerKey = `notices.blocker.${due.blocker ?? ""}`;
            const holds = due.blocker
              ? has(blockerKey)
                ? t(blockerKey)
                : t("notices.blocker.other")
              : due.later
                ? t("notices.goes_at", { when: when(due.due_at) })
                : t("notices.goes_soon");
            return (
              <li key={`${due.kind}-${index}`} className="flex flex-col gap-0.5 text-sm">
                <span className="text-text-primary">
                  {t("notices.due", { kind: kindWords(due.kind), name: due.person })}
                </span>
                <span className={due.blocker ? "text-text-secondary-dark" : "text-text-muted"}>
                  {holds}
                  {place ? (
                    <>
                      {" "}
                      <Link href={place} className="text-primary font-semibold">
                        {t("notices.blocker_go")}
                      </Link>
                    </>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {read.people.length > 0 ? (
        <ul
          className={`m-0 flex list-none flex-col gap-2 p-0 ${read.due.length > 0 ? "border-grey-100 border-t pt-3" : ""}`}
        >
          {read.people.map((person) => (
            <li key={person.person_id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="flex flex-col">
                <span className="text-text-primary">{person.name}</span>
                <span className="text-text-muted">
                  {person.phone === false
                    ? t("notices.person.no_phone")
                    : person.stopped
                      ? t(`notices.person.stopped_${person.stopped}`)
                      : t("notices.person.told")}
                </span>
              </span>
              {person.phone ? (
                <ConfirmButton
                  act={
                    person.stopped
                      ? {
                          key: `resume-${person.person_id}`,
                          label: t("notices.resume"),
                          title: t("notices.resume_title", { name: person.name }),
                          line: t("notices.resume_line"),
                          run: stopNoticesAction.bind(null, caseId, person.person_id, false),
                        }
                      : {
                          key: `stop-${person.person_id}`,
                          label: t("notices.stop"),
                          title: t("notices.stop_title", { name: person.name }),
                          line: t("notices.stop_line"),
                          run: stopNoticesAction.bind(null, caseId, person.person_id, true),
                        }
                  }
                  words={acts}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {read.sent.length > 0 ? (
        <ol className="m-0 flex list-none flex-col p-0">
          {read.sent.map((sent) => (
            <li key={sent.id} className="border-grey-100 flex flex-col gap-1 border-t py-2.5 first:border-t-0">
              <span className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-text-primary font-semibold">{kindWords(sent.kind)}</span>
                <Chip tone={STATE_TONE[sent.state] ?? "neutral"}>{stateWords(sent.state)}</Chip>
                <span className="text-text-muted text-xs sm:ml-auto">
                  {t("notices.sent_to", { name: sent.person ?? t("notices.someone"), when: when(sent.at) })}
                </span>
              </span>
              {sent.body ? (
                <details className="text-sm">
                  <summary className="text-primary cursor-pointer font-semibold">{t("notices.read_text")}</summary>
                  <p className="text-text-secondary-dark m-0 mt-1 whitespace-pre-line">{sent.body}</p>
                </details>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </Card>
  );
}
