// The words of a meeting with a lawyer (parity AT-032), from the catalog, with the times as the system lists them
// (never the AI's), and the work that writes them outside a turn: the offer after a lawyer's outcome, the word that the
// case goes on, and the reminder a day before. The database checks again and writes inside the 24 hours only.
import { momentWords, timesList, type MeetingTime } from "@onejur/rules/meetings";
import type { Handler } from "../../../infra/worker/types.ts";
import { t } from "../views/words.ts";

export interface MeetingJson {
  id: string;
  status: "offered" | "to_person" | "scheduled" | "done" | "cancelled";
  blocks: boolean;
  case_id: string | null;
  lawyer: string | null;
  offered: { inicio: string; fim: string }[];
  starts_at: string | null;
  mode: "call" | "video" | "office" | null;
  video_link: string | null;
  paused: boolean;
}

/** The free times as the client's list reads them. */
export const timesOf = (offered: MeetingJson["offered"]): MeetingTime[] =>
  offered.map((time) => ({ startsAt: time.inicio, endsAt: time.fim }));

export const hello = (firstName: string | null | undefined) =>
  firstName ? t("meeting.hello", { name: firstName }) : t("meeting.hello_none");

const lawyerName = (lawyer: string | null | undefined) => lawyer || t("meeting.lawyer_none");

/** Who the client talks with, as OneJur introduces them. */
export function whoWords(lawyer: string | null, isCaseLawyer: boolean): string {
  if (!lawyer) return t("meeting.who_none");
  return isCaseLawyer ? t("meeting.who_case", { lawyer }) : t("meeting.who_firm", { lawyer });
}

export function howWords(mode: MeetingJson["mode"], link: string | null): string {
  if (mode === "video") return t("meeting.how.video", { link: link ?? "" });
  if (mode === "office") return t("meeting.how.office");
  return t("meeting.how.call");
}

/** The free times offered at the client's ask, stopping the case or not. */
export function offerAsk(times: MeetingTime[], lawyer: string | null, isCaseLawyer: boolean, paused: boolean): string {
  const who = whoWords(lawyer, isCaseLawyer);
  const list = timesList(times);
  return paused
    ? t("meeting.offer_ask_paused", { pause: t("meeting.pause"), who, list })
    : t("meeting.offer_ask", { who, list });
}

/** The free times offered because the client asked another time for the meeting set. */
export const offerMove = (times: MeetingTime[], lawyer: string | null, movedFrom: string) =>
  t("meeting.offer_move", { lawyer: lawyerName(lawyer), moment: momentWords(movedFrom), list: timesList(times) });

/** The time set, as OneJur confirms it. */
export function bookedText(
  meeting: { startsAt: string; lawyer: string | null; mode: MeetingJson["mode"]; link: string | null; paused: boolean },
  hasCase: boolean,
  now: Date,
): string {
  const parts = [
    t("meeting.booked", {
      moment: momentWords(meeting.startsAt),
      lawyer: lawyerName(meeting.lawyer),
      how: howWords(meeting.mode, meeting.link),
    }),
  ];
  if (Date.parse(meeting.startsAt) - now.getTime() > 24 * 3_600_000) parts.push(t("meeting.booked_remind"));
  if (meeting.paused) parts.push(t("meeting.booked_paused"));
  else if (hasCase) parts.push(t("meeting.booked_goes_on"));
  return parts.join(" ");
}

/** The client called off the meeting, or their ask. */
export function cancelledText(meeting: MeetingJson): string {
  const first = meeting.starts_at
    ? t("meeting.cancelled", { moment: momentWords(meeting.starts_at) })
    : t("meeting.cancelled_ask");
  return `${first} ${meeting.paused ? t("meeting.cancelled_paused") : t("meeting.cancelled_more")}`;
}

interface WordTarget extends MeetingJson {
  org_id: string;
  first_name: string | null;
  window_open: boolean;
  is_case_lawyer: boolean;
  previous: "seguir" | "remarcar" | "faltou" | null;
}

/** The words of one meeting's work: the reminder, the offer after an outcome, or the word that the case goes on. */
export function wordOf(target: WordTarget, what: "reminder" | "offer" | "go_on"): string {
  const hi = hello(target.first_name);
  const lawyer = lawyerName(target.lawyer);
  if (what === "reminder" && target.starts_at) {
    return t("meeting.reminder", {
      hello: hi,
      lawyer,
      moment: momentWords(target.starts_at),
      how: howWords(target.mode, target.video_link),
    });
  }
  if (what === "go_on") return t("meeting.go_on", { hello: hi, lawyer });
  if (target.status === "to_person") return t("meeting.to_person_again", { hello: hi });
  const list = timesList(timesOf(target.offered));
  return target.previous === "faltou"
    ? t("meeting.offer_missed", { hello: hi, lawyer, list })
    : t("meeting.offer_again", { hello: hi, lawyer, list });
}

const meetingWork =
  (fixed: "reminder" | null): Handler =>
  async (ctx) => {
    const id = ctx.job.key;
    const tries = fixed ? [fixed] : (["offer", "go_on"] as const);
    for (const what of tries) {
      const [row] = await ctx.sql<{ t: WordTarget | null }[]>`
        select worker.meeting_word_target(${id}::uuid, ${what}) as t`;
      const target = row?.t;
      if (!target) continue;
      const body = wordOf(target, what);
      return async (tx) => {
        const [done] = await tx<{ r: string }[]>`
          select worker.meeting_word_write(${id}::uuid, ${what}, ${body}, ${t("meeting.call_word")}) as r`;
        ctx.log("meeting_word", { what, outcome: done?.r ?? null });
      };
    }
    return undefined;
  };

export const meetingWord = meetingWork(null);
export const meetingReminder = meetingWork("reminder");
