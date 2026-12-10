// Segurança (parity ID-040; D3): the second factor every person of a firm has, since when, and the change of device in
// place. The recent activity of the sign-ins joins with the trail of entries (ID-014), a later part of F1.
import { CheckCircleIcon, ShieldCheckIcon } from "@phosphor-icons/react/ssr";
import { identityWords as t, myFactor } from "../../../../../domains/identidade/index.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { DeviceChange } from "./device-change.tsx";

export const metadata = { title: t("settings.security") };

const DAY = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

export default async function SecurityPage() {
  const factor = await myFactor().catch(() => ({ code: "failed", since: null }));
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
    </>
  );
}
