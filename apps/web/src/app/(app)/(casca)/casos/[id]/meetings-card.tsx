// The case's meetings with a lawyer (parity AT-032): where each stands (the times offered waiting for the client, a
// person agreeing on the time, set for a moment with whom and how, or held), whether the case is stopped until one, the
// reminder, and, once a meeting began, how the case goes on, said by a sócio or an advogado. Shown only when the case
// has a meeting or a pause. Its own read: when it fails, only this card says so.
import { CalendarCheckIcon } from "@phosphor-icons/react/ssr";
import {
  atendimentoRefusals,
  atendimentoWhen as when,
  atendimentoWords as t,
  meetingLine,
  readCaseMeetings,
} from "../../../../../domains/atendimento/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { decideMeetingAction } from "./actions.ts";

const TONE: Record<string, Tone> = { offered: "info", to_person: "warning", scheduled: "primary", done: "success" };
const OUTCOMES = ["seguir", "remarcar", "faltou"] as const;

export async function MeetingsCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCaseMeetings(claims, caseId).catch(() => undefined);
  if (read === undefined) return <CardFailed title={t("meeting.card_title")} what={t("meeting.card_what")} />;
  if (read === null || (read.meetings.length === 0 && read.paused === null)) return null;
  const acts = {
    back: t("notices.back"),
    confirm: t("notices.confirm"),
    save: t("notices.confirm"),
    working: t("notices.working"),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["meeting_not_found", "meeting_not_held", "outcome_invalid"]),
  };
  return (
    <Card id="reuniao">
      <CardTitle icon={<CalendarCheckIcon size={22} aria-hidden />} hint={t("meeting.card_hint")}>
        {t("meeting.card_title")}
      </CardTitle>
      {read.paused ? (
        <p className="bg-warning-tint text-text-primary m-0 rounded-md px-3 py-2 text-sm">
          {t("meeting.paused_line", { when: when(read.paused.since) })}
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col p-0">
        {read.meetings.map((meeting) => (
          <li
            key={meeting.id}
            className="border-grey-100 flex flex-col gap-2 border-t py-3 first:border-t-0 first:pt-0"
          >
            <span className="flex flex-wrap items-center gap-2">
              <Chip tone={TONE[meeting.status] ?? "neutral"}>
                {t(`meeting.status.${meeting.status === "cancelled" ? "done" : meeting.status}`)}
              </Chip>
              <span className="text-text-primary text-sm">
                {meeting.status === "done" && meeting.outcome
                  ? t(`meeting.outcome.${meeting.outcome}`)
                  : meetingLine(meeting)}
              </span>
            </span>
            {meeting.subject ? (
              <span className="text-text-secondary-dark text-sm">
                {t("meeting.subject", { subject: meeting.subject })}
              </span>
            ) : null}
            {meeting.reminder ? (
              <span className="text-text-muted text-sm">{t(`meeting.reminder_${meeting.reminder}`)}</span>
            ) : null}
            {meeting.status === "scheduled" && meeting.held && read.decides ? (
              <span className="flex flex-col gap-2">
                <span className="text-text-primary text-sm font-semibold">{t("meeting.held")}</span>
                <span className="flex flex-wrap gap-2">
                  {OUTCOMES.map((outcome) => (
                    <ConfirmButton
                      key={outcome}
                      variant={outcome === "seguir" ? "primary" : "outline"}
                      act={{
                        key: `${meeting.id}-${outcome}`,
                        label: t(`meeting.decide.${outcome}`),
                        title: t(`meeting.decide.${outcome}`),
                        line: t(`meeting.decide.${outcome}_line`),
                        run: decideMeetingAction.bind(null, caseId, meeting.id, outcome),
                      }}
                      words={acts}
                    />
                  ))}
                </span>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
