// Conexões (parity ID-045, ID-058): the firm's accounts at its vendors, each with its state in words, for who manages
// the firm account, who may end one (its token is discarded at once); and the lawyers' authorizations (ID-059,
// ID-060), each read and ended by its own lawyer, the sócios and who manages; one the firm or the system ended stays
// in its lawyer's list with why, since the bell sends them here. The cards that connect an account come with their
// domains (WhatsApp in F4, signatures in F3, the Google calendar of hearings in F6).
// The client's signature (parity CA-050) has its own card: the firm's signature account, and where the stand-in is
// offered (SIGNATURES_SIMULATOR, never in production) for a firm whose simulators the operator keeps on (the user,
// 2026-12-16), the stand-in to connect in its place.
// The court's channel (D53) has its card where a court opened its channel to OneJur: the firm's credential there.
// The page follows the database (the mark conexoes): a token that expires or fails shows at once.
import { PlugsConnectedIcon, PlugsIcon, ShieldCheckIcon, SignatureIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import {
  identityRefusals,
  identityWords as t,
  readFirmConnections,
  type FirmConnection,
} from "../../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { standIn } from "../../../../../infra/stand-in.ts";
import { connectSimulatorAction, disconnectAction, endCustodyAction } from "./actions.ts";
import { CalendarCard } from "./calendar-card.tsx";
import { MniCard } from "./mni-card.tsx";
import { WhatsappCard } from "./whatsapp-card.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("settings.connections") };

const ZONE = "America/Sao_Paulo";
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });

const TONE: Record<FirmConnection["status"], Tone> = {
  pending: "primary",
  connected: "success",
  error: "error",
  expired: "warning",
  disconnected: "neutral",
};

const at = (iso: string) => ({ day: DAY.format(new Date(iso)), time: TIME.format(new Date(iso)) });

/** Why a custody ended, for its lawyer, when somebody else or the system ended it. */
function endedLine(c: FirmConnection): string {
  const when = at(c.disconnected_at ?? new Date().toISOString());
  switch (c.last_error) {
    case "by_firm":
    case "psc_refused":
    case "psc_moved":
    case "certificate_missing":
    case "court_refused":
    case "not_lawyer":
      return t(`connections.custody_ended_${c.last_error}`, when);
    case "key_retired":
    case "key_lost":
    case "seal_broken":
      return t("connections.custody_ended_sealed_lost", when);
    default:
      return t("connections.custody_ended_other", when);
  }
}

/** What the state of an account means for the firm, in one line. */
function stateLine(c: FirmConnection): string {
  if (c.custody && c.status === "pending") return t("connections.custody_line_pending");
  if (c.custody && c.status === "disconnected") return endedLine(c);
  switch (c.status) {
    case "pending":
      return t("connections.line_pending");
    case "connected": {
      const used = c.last_used_at ? t("connections.line_used", at(c.last_used_at)) : t("connections.line_unused");
      return c.expires_at ? `${used} ${t("connections.line_until", at(c.expires_at))}` : used;
    }
    case "error":
      return c.last_error === "key_lost" || c.last_error === "seal_broken"
        ? t("connections.line_lost")
        : t("connections.line_error");
    case "expired":
      return c.expires_at ? t("connections.line_expired", at(c.expires_at)) : t("connections.line_expired_now");
    case "disconnected":
      return c.disconnected_at ? t("connections.line_ended", at(c.disconnected_at)) : t("connections.line_ended_now");
  }
}

function Account({ c, end }: { c: FirmConnection; end: ReactNode }) {
  return (
    <li className="border-grey-100 flex flex-wrap items-start justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary font-semibold">{c.label}</span>
          <Chip tone={TONE[c.status]}>
            {c.custody && c.status === "disconnected"
              ? t("connections.custody_status_ended")
              : t(`connections.status_${c.status}`)}
          </Chip>
        </span>
        <span className="text-text-secondary-dark text-sm">{stateLine(c)}</span>
      </span>
      {end}
    </li>
  );
}

export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const agenda = typeof params.agenda === "string" && /^[a-z_]{2,40}$/u.test(params.agenda) ? params.agenda : null;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmConnections(claims).catch(() => null);
  const view = read?.viewer.ok ? read.connections : null;
  const header = <PageHeader title={t("settings.connections")} hint={t("connections.hint")} />;
  if (!view) {
    return (
      <>
        {header}
        <CardFailed title={t("connections.card")} what={t("connections.what")} />
      </>
    );
  }
  // The firm's credential for a court's channel (D53) has its own card, by court.
  const accounts = view.connections.filter((c) => c.custody === null && !/^mni[.]/u.test(c.provider));
  // A custody ended by its own lawyer leaves the list; one the firm or the system ended stays in its lawyer's, with why.
  const custodies = view.connections.filter(
    (c) => c.custody !== null && (c.status !== "disconnected" || (c.mine === true && c.last_error !== null)),
  );
  // The firm's signature account: the newest connected, as the cases use it.
  const signature = accounts.find((c) => c.status === "connected" && /^signature[.]/u.test(c.provider)) ?? null;
  // The stand-in only where it is offered and for a firm whose simulators the operator keeps on (2026-12-16).
  const simulator = view.stand_ins && standIn("SIGNATURES_SIMULATOR");
  const words = {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: t("error.failed"),
    errors: identityRefusals(["not_allowed", "not_found"]),
  };
  return (
    <>
      {header}
      <Card>
        <CardTitle
          icon={<PlugsConnectedIcon size={22} aria-hidden />}
          aside={view.manages && accounts.length > 0 ? String(accounts.length) : undefined}
        >
          {t("connections.card")}
        </CardTitle>
        {!view.manages ? (
          <p className="text-text-muted text-sm">{t("connections.only_managers")}</p>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={<PlugsIcon size={32} />}
            title={t("connections.empty_title")}
            line={t("connections.empty_line")}
          />
        ) : (
          <ul className="flex flex-col">
            {accounts.map((c) => (
              <Account
                key={c.id}
                c={c}
                end={
                  !c.can_end || c.status === "disconnected" || c.status === "expired" ? null : (
                    <ConfirmButton
                      act={{
                        key: `end-${c.id}`,
                        label: t("connections.end"),
                        title: t("connections.end_title", { label: c.label }),
                        line: t("connections.end_line"),
                        run: disconnectAction.bind(null, c.id),
                      }}
                      words={words}
                    />
                  )
                }
              />
            ))}
          </ul>
        )}
      </Card>
      <WhatsappCard claims={claims} words={words} />
      <CalendarCard claims={claims} said={agenda} />
      <MniCard claims={claims} acts={words} />
      {view.manages ? (
        <Card>
          <CardTitle icon={<SignatureIcon size={22} aria-hidden />}>{t("connections.signature_card")}</CardTitle>
          <p className="text-text-secondary-dark m-0 text-sm">{t("connections.signature_line")}</p>
          {signature ? (
            <p className="text-text-primary m-0 text-sm font-semibold">
              {t("connections.signature_in_use", { label: signature.label })}
            </p>
          ) : simulator ? (
            <div className="flex flex-col gap-2">
              <p className="text-text-muted m-0 text-sm">{t("connections.signature_simulator_line")}</p>
              <ConfirmButton
                act={{
                  key: "connect-simulator",
                  label: t("connections.signature_simulator"),
                  title: t("connections.signature_simulator_title"),
                  line: t("connections.signature_simulator_confirm"),
                  run: connectSimulatorAction,
                }}
                words={words}
              />
            </div>
          ) : (
            <p className="text-text-muted m-0 text-sm">{t("connections.signature_not_yet")}</p>
          )}
        </Card>
      ) : null}
      {custodies.length > 0 ? (
        <Card>
          <CardTitle icon={<ShieldCheckIcon size={22} aria-hidden />} aside={String(custodies.length)}>
            {t("connections.custodies")}
          </CardTitle>
          <p className="text-text-secondary-dark mb-2 text-sm">{t("connections.custodies_line")}</p>
          <ul className="flex flex-col">
            {custodies.map((c) => {
              const label = c.mine
                ? t(`connections.custody_${c.custody ?? "cloud_signature"}_mine`, { label: c.label })
                : t(`connections.custody_${c.custody ?? "cloud_signature"}`, {
                    name: c.owner ?? t("connections.owner_gone"),
                    label: c.label,
                  });
              return (
                <Account
                  key={c.id}
                  c={{ ...c, label }}
                  end={
                    c.can_end && c.status !== "disconnected" ? (
                      <ConfirmButton
                        act={{
                          key: `end-${c.id}`,
                          label: t("connections.custody_end"),
                          title: t("connections.custody_end_title"),
                          line: t("connections.custody_end_line", { label }),
                          run: endCustodyAction.bind(null, c.id),
                        }}
                        words={words}
                      />
                    ) : null
                  }
                />
              );
            })}
          </ul>
        </Card>
      ) : null}
      <LiveTopics topics={["conexoes", "conversas"]} />
    </>
  );
}
