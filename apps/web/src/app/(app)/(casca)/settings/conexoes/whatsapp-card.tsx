// The firm's WhatsApp on Conexões (parity AT-001, AT-006, AT-007, AT-009): the one number of the firm, how it is
// connected and since when, for who manages the firm account to disconnect it; with none, the way to connect it. Where
// the simulator stands (WHATSAPP_SIMULATOR, never in production), it may be connected in its place, with the page that
// plays a client. Its own read: when it fails, only this card says so.
import { WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  atendimentoPhone as phone,
  atendimentoRefusals,
  atendimentoWords as t,
  readWhatsapp,
} from "../../../../../domains/atendimento/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { standIn } from "../../../../../infra/stand-in.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { acceptWebRiskAction, connectWhatsappSimulatorAction, disconnectWhatsappAction } from "./actions.ts";

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

export async function WhatsappCard({
  claims,
  words,
}: {
  claims: Claims;
  words: { back: string; confirm: string; save: string; working: string; failed: string };
}) {
  const read = await readWhatsapp(claims).catch(() => null);
  if (!read || !read.viewer.ok || !read.view) return <CardFailed title={t("wa.title")} what={t("wa.title")} />;
  const { manages, number, web_risk: risk } = read.view;
  const active = number?.state === "active" ? number : null;
  const simulator = standIn("WHATSAPP_SIMULATOR");
  const acts = { ...words, errors: atendimentoRefusals(["number_in_use", "simulator_off", "number_not_found"]) };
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
      {active ? <WebRisk provider={active.provider} risk={risk} manages={manages} acts={acts} /> : null}
      {active ? null : (
        <div className="flex flex-col gap-2">
          <p className="text-text-secondary-dark m-0 text-sm">
            {number?.disconnected_at
              ? `${t("wa.none")} ${t("wa.disconnected", { day: DAY.format(new Date(number.disconnected_at)) })}`
              : t("wa.none")}
          </p>
          {manages ? (
            <>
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
