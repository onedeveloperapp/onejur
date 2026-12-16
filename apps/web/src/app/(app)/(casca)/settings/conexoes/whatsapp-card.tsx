// The firm's WhatsApp on Conexões (parity AT-001, AT-006, AT-007, AT-009): the one number of the firm, how it is
// connected and since when, for who manages the firm account to disconnect it; with none, the way to connect it. Where
// the simulator is offered (WHATSAPP_SIMULATOR, never in production) and the operator keeps the firm's simulators on
// (the user, 2026-12-16), it may be connected in its place, with the page that plays a client. Its own read: when it
// fails, only this card says so.
// WhatsApp Web, the way of the pilot (the user, 2026-12-15): who manages the firm account reads the risk, accepts it and
// reads a QR with the firm's phone, which the worker writes as the platform's OpenWA gives it; a number of WhatsApp Web
// that stopped answering says since when, with the QR to read again.
import { WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  atendimentoPhone as phone,
  atendimentoRefusals,
  atendimentoWords as t,
  readWhatsapp,
  type WebLink,
} from "../../../../../domains/atendimento/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { standIn } from "../../../../../infra/stand-in.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { QrLinkPanel } from "../../../../../ui/qr-link.tsx";
import {
  acceptWebRiskAction,
  beginWebLinkAction,
  cancelWebLinkAction,
  connectWhatsappSimulatorAction,
  disconnectWhatsappAction,
} from "./actions.ts";

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const TIME = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
/** How long the worker offers a QR (domains/atendimento/work/web.ts). */
const LINK_MINUTES = 5;
const FAILURES = {
  phone_elsewhere: "wa.web.fail.phone_elsewhere",
  other_phone: "wa.web.fail.other_phone",
  number_in_use: "wa.web.fail.number_in_use",
  number_gone: "wa.web.fail.number_gone",
  openwa_unavailable: "wa.web.fail.openwa_unavailable",
  openwa_not_configured: "wa.web.fail.openwa_not_configured",
  session_missing: "wa.web.fail.session_missing",
} as const;

/** What became of a linking by QR that ended in the last minutes, in the words of the firm. */
function endedLine(link: WebLink): string {
  if (link.state === "linked") return t("wa.web.ended.linked");
  if (link.state === "cancelled") return t("wa.web.ended.cancelled");
  if (link.state === "expired") return t("wa.web.ended.expired");
  const key = link.failure ? FAILURES[link.failure as keyof typeof FAILURES] : undefined;
  return t(key ?? "wa.web.fail.other");
}

export async function WhatsappCard({
  claims,
  words,
}: {
  claims: Claims;
  words: { back: string; confirm: string; save: string; working: string; failed: string };
}) {
  const read = await readWhatsapp(claims).catch(() => null);
  if (!read || !read.viewer.ok || !read.view) return <CardFailed title={t("wa.title")} what={t("wa.title")} />;
  const { manages, number, web_risk: risk, link } = read.view;
  const active = number?.state === "active" ? number : null;
  // The simulator only where it is offered and for a firm whose simulators the operator keeps on (2026-12-16).
  const simulator = read.view.stand_ins && standIn("WHATSAPP_SIMULATOR");
  const acts = {
    ...words,
    errors: atendimentoRefusals(["number_in_use", "simulator_off", "number_not_found", "risk_not_accepted"]),
  };
  const open = link && !link.ended_at ? link : null;
  const ended = link?.ended_at ? link : null;
  const connectWeb = {
    key: "wa-web",
    label: t("wa.web.connect"),
    title: t("wa.web.risk_title"),
    line: t("wa.web.risk_line"),
    run: beginWebLinkAction,
  };
  const linking =
    open && manages ? (
      <QrLinkPanel
        qr={open.qr}
        stop={cancelWebLinkAction.bind(null, open.id)}
        words={{
          preparing: t("wa.web.preparing"),
          steps: t("wa.web.steps"),
          alt: t("wa.web.qr_alt"),
          changes: t("wa.web.qr_changes", {
            time: TIME.format(new Date(Date.parse(open.created_at) + LINK_MINUTES * 60_000)),
          }),
          stop: t("wa.web.stop"),
          failed: t("error.failed"),
        }}
      />
    ) : null;
  return (
    <Card>
      <CardTitle icon={<WhatsappLogoIcon size={22} aria-hidden />} hint={t("wa.info")}>
        {t("wa.title")}
      </CardTitle>
      {active ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <span className="flex flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-text-primary font-semibold">
                {t("wa.connected", { phone: phone(active.display_phone) })}
              </span>
              <Chip tone={active.provider === "simulator" ? "info" : "success"}>
                {t(`wa.provider.${active.provider}`)}
              </Chip>
            </span>
            <span className="text-text-secondary-dark text-sm">
              {t("wa.since", { day: DAY.format(new Date(active.connected_at)) })}
            </span>
            {active.provider === "openwa" && active.web_state === "offline" && active.web_offline_since ? (
              <span className="text-text-primary max-w-xl text-sm">
                {t("wa.web.offline", {
                  day: DAY.format(new Date(active.web_offline_since)),
                  time: TIME.format(new Date(active.web_offline_since)),
                })}
              </span>
            ) : null}
            {active.provider === "simulator" && active.phone_number_id ? (
              <Link
                href={`/simulador/whatsapp/${active.phone_number_id}`}
                className="text-primary text-sm font-semibold"
              >
                {t("wa.open_simulator")}
              </Link>
            ) : null}
          </span>
          {manages ? (
            <ConfirmButton
              act={{
                key: "wa-disconnect",
                label: t("wa.disconnect"),
                title: t("wa.disconnect"),
                line: t("wa.disconnect_hint"),
                run: disconnectWhatsappAction.bind(null, active.id),
              }}
              words={acts}
            />
          ) : null}
        </div>
      ) : null}
      {ended && manages ? <p className="text-text-secondary-dark m-0 text-sm">{endedLine(ended)}</p> : null}
      {active?.provider === "openwa" && manages ? (
        open ? (
          linking
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <span className="text-text-muted max-w-xl text-sm">{t("wa.web.again_line")}</span>
            <ConfirmButton
              act={{ ...connectWeb, key: "wa-web-again", label: t("wa.web.again"), title: t("wa.web.again") }}
              words={acts}
            />
          </div>
        )
      ) : null}
      {active ? <WebRisk provider={active.provider} risk={risk} manages={manages} acts={acts} /> : null}
      {active ? null : (
        <div className="flex flex-col gap-2">
          <p className="text-text-secondary-dark m-0 text-sm">
            {number?.disconnected_at
              ? number.provider === "openwa" && number.disconnect_reason === "session_gone"
                ? t("wa.web.gone", { day: DAY.format(new Date(number.disconnected_at)) })
                : `${t("wa.none")} ${t("wa.disconnected", { day: DAY.format(new Date(number.disconnected_at)) })}`
              : t("wa.none")}
          </p>
          {manages ? (
            <>
              <div className="border-grey-100 flex flex-col gap-2 border-t pt-3">
                <span className="text-text-primary text-sm font-semibold">{t("wa.web.title")}</span>
                {open ? (
                  linking
                ) : (
                  <>
                    <p className="text-text-secondary-dark m-0 max-w-xl text-sm">{t("wa.web.lead")}</p>
                    <div>
                      <ConfirmButton act={connectWeb} words={acts} />
                    </div>
                  </>
                )}
              </div>
              <p className="text-text-muted m-0 text-sm">{t("wa.official_soon")}</p>
              {simulator ? (
                <div className="flex flex-col gap-2">
                  <p className="text-text-muted m-0 text-sm">{t("wa.simulator_hint")}</p>
                  <ConfirmButton
                    act={{
                      key: "wa-simulator",
                      label: t("wa.connect_simulator"),
                      title: t("wa.connect_simulator"),
                      line: t("wa.simulator_hint"),
                      run: connectWhatsappSimulatorAction,
                    }}
                    words={acts}
                  />
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-text-muted m-0 text-sm">{t("wa.manager_only")}</p>
          )}
        </div>
      )}
    </Card>
  );
}

/**
 * The process notices out of the 24 hours a client's message opens (D34, D55): through the official API they wait for
 * the templates the Meta app brings; through WhatsApp Web (the simulator stands for it) they go once who manages the
 * firm accepts the risk, said in full before they accept, and taken back the same way.
 */
function WebRisk({
  provider,
  risk,
  manages,
  acts,
}: {
  provider: "meta" | "openwa" | "simulator";
  risk: { accepted_at: string; accepted_by: string | null } | null;
  manages: boolean;
  acts: Parameters<typeof ConfirmButton>[0]["words"];
}) {
  if (provider === "meta") {
    return <p className="text-text-muted m-0 text-sm">{t("wa.risk_meta")}</p>;
  }
  return (
    <div className="border-grey-100 flex flex-wrap items-start justify-between gap-3 border-t pt-3">
      <span className="flex flex-col gap-1">
        <span className="text-text-primary text-sm font-semibold">{t("wa.risk_title")}</span>
        <span className="text-text-secondary-dark text-sm">
          {risk
            ? t("wa.risk_accepted", {
                name: risk.accepted_by ?? t("wa.risk_someone"),
                day: DAY.format(new Date(risk.accepted_at)),
              })
            : t("wa.risk_waiting")}
        </span>
      </span>
      {manages ? (
        <ConfirmButton
          act={
            risk
              ? {
                  key: "wa-risk-withdraw",
                  label: t("wa.risk_withdraw"),
                  title: t("wa.risk_withdraw"),
                  line: t("wa.risk_withdraw_line"),
                  run: acceptWebRiskAction.bind(null, false),
                }
              : {
                  key: "wa-risk-accept",
                  label: t("wa.risk_accept"),
                  title: t("wa.risk_accept_title"),
                  line: t("wa.risk_line"),
                  run: acceptWebRiskAction.bind(null, true),
                }
          }
          words={acts}
        />
      ) : null}
    </div>
  );
}
