// OneJur's own WhatsApp (the user, 2026-12-15): the number that sends the urgent lines of the bell to the WhatsApp of
// each person of the firms, linked in the pilot by WhatsApp Web with the QR read on its phone. The console shows it in
// use or not, whether it answers, the QR while a linking is open, what became of the last one, and what went to the
// teams in seven days.
import { WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import {
  operatorRefusals,
  operatorWords as t,
  readPlatformWhatsapp,
  type OperadorKey,
  type PlatformWhatsapp,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { QrLinkPanel } from "../../../../ui/qr-link.tsx";
import { beginPlatformLinkAction, cancelPlatformLinkAction, disconnectPlatformNumberAction } from "./actions.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("platform_wa.title") };

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
/** How long the worker offers a QR (domains/atendimento/work/web.ts). */
const LINK_MINUTES = 5;
const SEND_STATES = ["sent", "reserved", "sending", "unconfirmed", "skipped", "failed"] as const;
const FAILURES = {
  phone_elsewhere: "platform_wa.fail.phone_elsewhere",
  other_phone: "platform_wa.fail.other_phone",
  openwa_unavailable: "platform_wa.fail.openwa_unavailable",
  openwa_not_configured: "platform_wa.fail.openwa_not_configured",
  session_missing: "platform_wa.fail.session_missing",
} as const;

function actsWords(): ActsWords {
  return {
    back: t("dossier.back_dialog"),
    confirm: t("dossier.confirm"),
    save: t("dossier.save"),
    working: t("dossier.working"),
    failed: t("error.failed"),
    errors: operatorRefusals(["not_operator", "in_visit", "no_session"]),
  };
}

function endedLine(link: NonNullable<PlatformWhatsapp["link"]>): string {
  if (link.state === "linked") return t("platform_wa.ended.linked");
  if (link.state === "cancelled") return t("platform_wa.ended.cancelled");
  if (link.state === "expired") return t("platform_wa.ended.expired");
  const key = link.failure ? FAILURES[link.failure as keyof typeof FAILURES] : undefined;
  return t(key ?? "platform_wa.fail.other");
}

export default async function PlatformWhatsappConsole() {
  const claims = await currentClaims();
  const read = claims ? await readPlatformWhatsapp(claims).catch(() => null) : null;
  const header = <PageHeader title={t("platform_wa.title")} hint={t("platform_wa.hint")} />;
  if (!read?.whatsapp) {
    return (
      <>
        {header}
        <CardFailed title={t("platform_wa.title")} what={t("platform_wa.what")} />
      </>
    );
  }
  const { number, link, sends, keys } = read.whatsapp;
  const active = number?.state === "active" ? number : null;
  const open = link && !link.ended_at ? link : null;
  const ended = link?.ended_at ? link : null;
  const words = actsWords();
  const connect = {
    key: "platform-wa-link",
    label: active ? t("platform_wa.again") : t("platform_wa.connect"),
    title: active ? t("platform_wa.again") : t("platform_wa.connect"),
    line: active ? t("platform_wa.again_line") : t("platform_wa.connect_line"),
    run: beginPlatformLinkAction,
  };
  const total = SEND_STATES.reduce((sum, state) => sum + (sends[state] ?? 0), 0);
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<WhatsappLogoIcon size={22} aria-hidden />}>{t("platform_wa.number")}</CardTitle>
        {active ? (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <span className="flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-text-primary font-semibold">
                  {t("platform_wa.connected", { phone: `+${active.display_phone}` })}
                </span>
                <Chip tone={active.web_state === "ready" ? "success" : "warning"}>
                  {t(active.web_state === "ready" ? "platform_wa.ready" : "platform_wa.offline")}
                </Chip>
              </span>
              <span className="text-text-secondary-dark text-sm">
                {t("platform_wa.since", { day: DAY.format(new Date(active.connected_at)) })}
              </span>
              {active.web_state === "offline" && active.web_offline_since ? (
                <span className="text-text-primary max-w-xl text-sm">
                  {t("platform_wa.offline_line", {
                    day: DAY.format(new Date(active.web_offline_since)),
                    time: TIME.format(new Date(active.web_offline_since)),
                  })}
                </span>
              ) : null}
            </span>
            <ConfirmButton
              act={{
                key: "platform-wa-disconnect",
                label: t("platform_wa.disconnect"),
                title: t("platform_wa.disconnect"),
                line: t("platform_wa.disconnect_line"),
                run: disconnectPlatformNumberAction,
              }}
              words={words}
            />
          </div>
        ) : (
          <p className="text-text-secondary-dark m-0 text-sm">
            {number?.disconnected_at
              ? number.disconnect_reason === "session_gone"
                ? t("platform_wa.gone", { day: DAY.format(new Date(number.disconnected_at)) })
                : `${t("platform_wa.none")} ${t("platform_wa.disconnected", { day: DAY.format(new Date(number.disconnected_at)) })}`
              : t("platform_wa.none")}
          </p>
        )}
        {ended ? <p className="text-text-secondary-dark m-0 text-sm">{endedLine(ended)}</p> : null}
        {open ? (
          <QrLinkPanel
            qr={open.qr}
            stop={cancelPlatformLinkAction.bind(null, open.id)}
            words={{
              preparing: t("platform_wa.preparing"),
              steps: t("platform_wa.steps"),
              alt: t("platform_wa.qr_alt"),
              changes: t("platform_wa.qr_changes", {
                time: TIME.format(new Date(Date.parse(open.created_at) + LINK_MINUTES * 60_000)),
              }),
              stop: t("platform_wa.stop"),
              failed: t("error.failed"),
            }}
          />
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <span className="text-text-muted max-w-xl text-sm">
              {active ? t("platform_wa.again_line") : t("platform_wa.connect_line")}
            </span>
            <ConfirmButton act={connect} words={words} />
          </div>
        )}
      </Card>
      <Card>
        <CardTitle>{t("platform_wa.sends")}</CardTitle>
        {total === 0 ? (
          <p className="text-text-muted m-0 text-sm">{t("platform_wa.sends_none")}</p>
        ) : (
          <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3">
            {SEND_STATES.filter((state) => (sends[state] ?? 0) > 0).map((state) => (
              <li key={state} className="flex items-baseline gap-2 text-sm">
                <span className="text-text-primary font-semibold tabular-nums">{sends[state]}</span>
                <span className="text-text-secondary-dark">{t(`platform_wa.state.${state}` as OperadorKey)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle hint={t("platform_wa.keys_hint")}>{t("platform_wa.keys")}</CardTitle>
        {keys.length === 0 ? (
          <p className="text-text-muted m-0 text-sm">{t("platform_wa.keys_none")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {keys.map((key) => (
              <li key={key}>
                <code className="bg-grey-25 text-text-secondary-dark rounded px-2 py-0.5 text-xs">{key}</code>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
