// Segurança (parity ID-040; D3): the second factor every person of a firm has, since when, and the change of device in
// place; and the recent activity (ID-014, OP-022): each sign-in with the device and the address it came from, whether
// it passed the second factor, the session reading now, and each visit of the support to the account, twenty a page.
import { CheckCircleIcon, ClockCounterClockwiseIcon, ShieldCheckIcon } from "@phosphor-icons/react/ssr";
import {
  deviceOf,
  identityWords as t,
  myFactor,
  readAccessTrail,
  type AccessTrail,
} from "../../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { DeviceChange } from "./device-change.tsx";

export const metadata = { title: t("settings.security") };

const ZONE = "America/Sao_Paulo";
const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: ZONE });
const TIME = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: ZONE });

/** "Chrome no Windows", or what of it is known. */
function deviceName(agent: string | null): string {
  const { browser, system } = deviceOf(agent);
  if (browser && system) {
    return t("security.device", { browser: t(`device.browser.${browser}`), system: t(`device.system.${system}`) });
  }
  if (browser) return t(`device.browser.${browser}`);
  if (system) return t("security.device_system", { system: t(`device.system.${system}`) });
  return t("security.device_unknown");
}

function Entry({ entry }: { entry: AccessTrail["rows"][number] }) {
  const at = new Date(entry.at);
  if (entry.kind === "visit") {
    const when = entry.live
      ? t("support.visit_live", { start: TIME.format(at) })
      : t("support.visit_when", {
          day: DAY.format(at),
          start: TIME.format(at),
          end: TIME.format(new Date(entry.ended_at ?? entry.at)),
        });
    return (
      <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary font-semibold">{t("security.visit")}</span>
          {entry.live ? <Chip tone="warning">{t("support.visit_live_chip")}</Chip> : null}
        </span>
        <span className="text-text-secondary-dark text-sm">{when}</span>
        <span className="text-text-muted text-sm">{t("support.visit_reason", { reason: entry.reason })}</span>
      </li>
    );
  }
  const when = t("security.entry_when", { day: DAY.format(at), time: TIME.format(at) });
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary font-semibold">{deviceName(entry.agent)}</span>
        {entry.current ? <Chip tone="primary">{t("security.this_session")}</Chip> : null}
      </span>
      <span className="text-text-secondary-dark text-sm">
        {[when, entry.ip ? t("security.entry_ip", { ip: entry.ip }) : null].filter(Boolean).join(" · ")}
      </span>
      <span className="text-text-muted text-sm">
        {entry.factor_at ? t("security.entry_factor") : t("security.entry_no_factor")}
      </span>
    </li>
  );
}

function Activity({ trail }: { trail: AccessTrail }) {
  const address = (page: number) => (page > 1 ? `/settings/seguranca?pagina=${page}` : "/settings/seguranca");
  return (
    <Card>
      <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />}>{t("security.activity")}</CardTitle>
      <p className="text-text-secondary-dark text-sm">{t("security.activity_lead")}</p>
      {trail.rows.length === 0 ? (
        <p className="text-text-muted text-sm">{t("security.activity_none")}</p>
      ) : (
        <ul className="flex flex-col">
          {trail.rows.map((entry) => (
            <Entry
              key={`${entry.kind}-${entry.at}-${entry.kind === "signin" ? entry.ip : entry.reason}`}
              entry={entry}
            />
          ))}
        </ul>
      )}
      {trail.page > 1 || trail.more ? (
        <div className="flex flex-wrap items-center gap-2">
          {trail.page > 1 ? (
            <ButtonLink href={address(trail.page - 1)} variant="outline" size="sm">
              {t("security.newer")}
            </ButtonLink>
          ) : null}
          {trail.more ? (
            <ButtonLink href={address(trail.page + 1)} variant="outline" size="sm">
              {t("security.older")}
            </ButtonLink>
          ) : null}
        </div>
      ) : null}
      <div className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <p className="text-text-secondary-dark text-sm">{t("security.not_you")}</p>
        <ButtonLink href="/senha" variant="text" size="sm">
          {t("security.new_password")}
        </ButtonLink>
      </div>
    </Card>
  );
}

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const page = Math.max(1, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1);
  const claims = await currentClaims();
  const [factor, read] = await Promise.all([
    myFactor().catch(() => ({ code: "failed", since: null })),
    claims ? readAccessTrail(claims, page).catch(() => null) : Promise.resolve(null),
  ]);
  const trail = read?.viewer.ok ? read.trail : null;
  return (
    <>
      <PageHeader title={t("settings.security")} hint={t("security.hint")} />
      <Card>
        <CardTitle icon={<ShieldCheckIcon size={22} aria-hidden />}>{t("security.factor")}</CardTitle>
        {factor.code === "in_visit" ? (
          <Notice tone="info">{t("security.in_visit")}</Notice>
        ) : factor.code ? (
          <Notice tone="error">{t("security.factor_unread")}</Notice>
        ) : (
          <Notice tone="success" icon={<CheckCircleIcon size={20} weight="fill" />}>
            {factor.since ? t("security.factor_since", { day: DAY.format(factor.since) }) : t("security.factor_on")}
          </Notice>
        )}
        {factor.code === "in_visit" ? null : (
          <DeviceChange
            words={{
              change: t("security.change_device"),
              lead: t("security.change_lead"),
              scan: t("factor.scan"),
              key: t("factor.key"),
              type: t("factor.type"),
              qrAlt: t("factor.qr_alt"),
              code: t("field.code"),
              confirm: t("factor.confirm"),
              confirming: t("factor.confirming"),
              starting: t("settings.working"),
              back: t("settings.back"),
              changed: t("security.changed"),
              startFailed: t("factor.start_failed"),
              failed: t("error.failed"),
              errors: {
                wrong_code: t("factor.wrong"),
                unavailable: t("error.unavailable"),
                old_device_kept: t("error.old_device_kept"),
              },
            }}
          />
        )}
      </Card>
      {trail ? (
        <Activity trail={trail} />
      ) : (
        <CardFailed title={t("security.activity")} what={t("security.activity_what")} />
      )}
    </>
  );
}
