// Acesso do suporte (parity OP-018; D43): whether OneJur's support may come into the firm now, until when, who let it
// and with what note, and the last ten visits with the person visited and the reason, never the operator's name.
// Everyone of the firm reads it; who manages the firm account, or a sócio, lets the support in for some hours and ends
// it at any moment. When the support asked to come in (OP-019), the page says when and why, and who decides answers
// by letting it in or with "Agora não". The page follows the database (the mark suporte), so a visit that starts or
// ends, or a request that arrives, shows at once.
import { CheckCircleIcon, ClockCounterClockwiseIcon, LifebuoyIcon } from "@phosphor-icons/react/ssr";
import {
  identityRefusals,
  identityWords as t,
  readSupportAccess,
  type SupportAccess,
} from "../../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { declineSupportAction, endSupportAction } from "./actions.ts";
import { SupportForm } from "./support-form.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("settings.support") };

const ZONE = "America/Sao_Paulo";
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
const HOURS = [1, 4, 24, 72, 168] as const;
const CODES = ["hours_invalid", "note_invalid", "not_allowed"];

function Visit({ visit }: { visit: SupportAccess["visits"][number] }) {
  const start = new Date(visit.started_at);
  const when = visit.live
    ? t("support.visit_live", { start: TIME.format(start) })
    : t("support.visit_when", {
        day: DAY.format(start),
        start: TIME.format(start),
        end: TIME.format(new Date(visit.ended_at ?? visit.started_at)),
      });
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary font-semibold">
          {visit.person ? t("support.visit_person", { name: visit.person }) : t("support.visit_person_gone")}
        </span>
        {visit.live ? <Chip tone="warning">{t("support.visit_live_chip")}</Chip> : null}
      </span>
      <span className="text-text-secondary-dark text-sm">{when}</span>
      <span className="text-text-muted text-sm">{t("support.visit_reason", { reason: visit.reason })}</span>
    </li>
  );
}

export default async function SupportPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readSupportAccess(claims).catch(() => null);
  const access = read?.viewer.ok ? read.access : null;
  const header = <PageHeader title={t("settings.support")} hint={t("support.hint")} />;
  if (!access) {
    return (
      <>
        {header}
        <CardFailed title={t("support.card")} what={t("support.what")} />
      </>
    );
  }
  const live = access.live;
  const until = live ? new Date(live.until) : null;
  const options = HOURS.filter((hours) => hours <= access.max_hours).map((hours) => ({
    value: String(hours),
    label: t(`support.hours_${hours}`),
  }));
  const errors = identityRefusals(CODES);
  const confirmWords = {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: t("error.failed"),
    errors,
  };
  const asked = !live && access.request ? new Date(access.request.requested_at) : null;
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<LifebuoyIcon size={22} aria-hidden />}>{t("support.card")}</CardTitle>
        {live && until ? (
          <>
            <Notice tone="success" icon={<CheckCircleIcon size={20} weight="fill" />}>
              {t("support.open", { day: DAY.format(until), time: TIME.format(until) })}
            </Notice>
            <p className="text-text-secondary-dark text-sm">
              {live.granted_by ? t("support.granted_by", { name: live.granted_by }) : t("support.granted_by_gone")}
              {live.note ? (
                <>
                  <br />
                  {t("support.note", { note: live.note })}
                </>
              ) : null}
            </p>
          </>
        ) : asked && access.request ? (
          <>
            <Notice tone="primary" icon={<LifebuoyIcon size={20} />}>
              {t("support.request", { day: DAY.format(asked), time: TIME.format(asked) })}
              <br />
              {t("support.request_reason", { reason: access.request.reason })}
            </Notice>
            {access.manages ? <p className="text-text-secondary-dark text-sm">{t("support.request_how")}</p> : null}
          </>
        ) : (
          <>
            <p className="text-text-primary font-semibold">{t("support.closed")}</p>
            <p className="text-text-secondary-dark text-sm">{t("support.how")}</p>
          </>
        )}
        {access.manages ? (
          <>
            <SupportForm
              options={options}
              initial={options.some((o) => o.value === "24") ? "24" : (options[0]?.value ?? "1")}
              words={{
                hours: t("support.hours"),
                note: t("support.note_label"),
                noteHint: t("support.note_hint"),
                submit: live ? t("support.change") : t("support.grant"),
                saving: t("support.saving"),
                saved: t("settings.saved"),
                failed: t("error.failed"),
                errors,
              }}
            />
            {live ? (
              <ConfirmButton
                className="self-start"
                act={{
                  key: "end-support",
                  label: t("support.end"),
                  title: t("support.end_title"),
                  line: t("support.end_line"),
                  run: endSupportAction,
                }}
                words={confirmWords}
              />
            ) : null}
            {asked ? (
              <ConfirmButton
                className="self-start"
                act={{
                  key: "decline-support",
                  label: t("support.decline"),
                  title: t("support.decline_title"),
                  line: t("support.decline_line"),
                  run: declineSupportAction,
                }}
                words={confirmWords}
              />
            ) : null}
          </>
        ) : (
          <p className="text-text-muted text-sm">{asked ? t("support.request_wait") : t("support.only_managers")}</p>
        )}
      </Card>
      <Card>
        <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />} aside={String(access.visits.length)}>
          {t("support.visits")}
        </CardTitle>
        {access.visits.length === 0 ? (
          <p className="text-text-muted text-sm">{t("support.no_visits")}</p>
        ) : (
          <ul className="flex flex-col">
            {access.visits.map((visit) => (
              <Visit key={visit.id} visit={visit} />
            ))}
          </ul>
        )}
      </Card>
      <LiveTopics topics={["suporte"]} />
    </>
  );
}
