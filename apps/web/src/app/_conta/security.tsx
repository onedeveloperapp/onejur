// The person's security (parity ID-007, ID-014, ID-040, OP-022; D3, D4): the devices whose codes open the account, one
// changed, a second one added beside it or one of the two taken away; and the recent activity, each sign-in with the
// device and the address it came from, whether it passed the second factor, the session reading now, and each visit of
// the support to the account, twenty a page. The same cards in the firm's settings and in the operator's console.
import { CheckCircleIcon, ClockCounterClockwiseIcon, ShieldCheckIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  deviceName,
  identityRefusal,
  identityRefusals,
  identityWords as t,
  myDevices,
  readAccessTrail,
  type AccessTrail,
  type Device,
} from "../../domains/identidade/index.ts";
import { currentClaims } from "../../infra/session.ts";
import { ConfirmButton } from "../../ui/acts-menu.tsx";
import { ButtonLink } from "../../ui/button.tsx";
import { Card, CardTitle } from "../../ui/card.tsx";
import { CardFailed } from "../../ui/card-failed.tsx";
import { Chip } from "../../ui/chip.tsx";
import { Notice } from "../../ui/notice.tsx";
import { removeDeviceAction } from "../actions/account.ts";
import { DeviceChange, type DeviceWords } from "./device-change.tsx";
import { factorKeyWords } from "./factor-key-words.ts";
import { LOCALE } from "@onejur/content";

const ZONE = "America/Sao_Paulo";
const DAY = new Intl.DateTimeFormat(LOCALE, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: ZONE });
const TIME = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit", timeZone: ZONE });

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

function Activity({ trail, base }: { trail: AccessTrail; base: string }) {
  const address = (page: number) => (page > 1 ? `${base}?pagina=${page}` : base);
  return (
    <Card>
      <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />} hint={t("security.activity_lead")}>
        {t("security.activity")}
      </CardTitle>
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
      <p className="border-grey-100 text-text-secondary-dark border-t pt-3 text-sm">
        {t("security.not_you")}{" "}
        <Link href="/senha" className="text-primary hover:text-primary-strong font-semibold">
          {t("security.new_password")}
        </Link>
      </p>
    </Card>
  );
}

function deviceWords(mode: "swap" | "add"): DeviceWords {
  const add = mode === "add";
  return {
    change: t(add ? "security.device_add" : "security.change_device"),
    lead: t(add ? "security.device_add_lead" : "security.change_lead"),
    factorKey: factorKeyWords(),
    type: t("factor.type"),
    code: t("field.code"),
    confirm: t("factor.confirm"),
    confirming: t("factor.confirming"),
    starting: t("settings.working"),
    back: t("settings.back"),
    changed: t(add ? "security.device_added" : "security.changed"),
    startFailed: t("factor.start_failed"),
    failed: t("error.failed"),
    errors: {
      wrong_code: t("factor.wrong"),
      unavailable: t("error.unavailable"),
      old_device_kept: t("error.old_device_kept"),
      devices_full: t("error.devices_full"),
    },
  };
}

function DeviceRow({ device, removable }: { device: Device; removable: boolean }) {
  const day = DAY.format(device.since);
  return (
    <li className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary flex items-center gap-2.5 text-sm">
        <CheckCircleIcon size={20} weight="fill" aria-hidden className="text-success shrink-0" />
        {t("security.device_since", { day, time: TIME.format(device.since) })}
      </span>
      {removable ? (
        <ConfirmButton
          variant="text"
          act={{
            key: `remove-${device.id}`,
            label: t("security.device_remove"),
            title: t("security.device_remove_title", { day }),
            line: t("security.device_remove_line"),
            confirm: t("security.device_remove"),
            run: removeDeviceAction.bind(null, device.id),
          }}
          words={{
            back: t("settings.back"),
            confirm: t("settings.confirm"),
            save: t("settings.save"),
            working: t("settings.working"),
            failed: identityRefusal("failed"),
            errors: identityRefusals(["last_device"]),
          }}
        />
      ) : null}
    </li>
  );
}

function Devices({ code, devices, account }: { code: string | null; devices: Device[]; account: string }) {
  if (code === "in_visit") return <Notice tone="info">{t("security.in_visit")}</Notice>;
  if (code) return <Notice tone="error">{t("security.factor_unread")}</Notice>;
  const two = devices.length > 1;
  return (
    <>
      <ul className="flex flex-col">
        {devices.map((device) => (
          <DeviceRow key={device.id} device={device} removable={two} />
        ))}
      </ul>
      <p className="text-text-secondary-dark text-sm">{t(two ? "security.device_two" : "security.device_one")}</p>
      {two ? null : (
        <>
          <DeviceChange mode="add" account={account} words={deviceWords("add")} />
          <DeviceChange mode="swap" account={account} words={deviceWords("swap")} />
        </>
      )}
    </>
  );
}

/** The two cards; `base` is the page they are on, for the pages of the activity. */
export async function SecurityCards({ page, base }: { page: number; base: string }) {
  const claims = await currentClaims();
  const [{ code, devices }, read] = await Promise.all([
    myDevices().catch(() => ({ code: "failed", devices: [] as Device[] })),
    claims ? readAccessTrail(claims, page).catch(() => null) : Promise.resolve(null),
  ]);
  const trail = read?.viewer.ok ? read.trail : null;
  return (
    <>
      <Card>
        <CardTitle icon={<ShieldCheckIcon size={22} aria-hidden />}>{t("security.factor")}</CardTitle>
        <Devices code={code} devices={devices} account={typeof claims?.email === "string" ? claims.email : ""} />
      </Card>
      {trail ? (
        <Activity trail={trail} base={base} />
      ) : (
        <CardFailed title={t("security.activity")} what={t("security.activity_what")} />
      )}
    </>
  );
}

/** The page asked, from the address. */
export function pageAsked(value: string | undefined): number {
  return Math.max(1, Number.parseInt(value ?? "1", 10) || 1);
}
