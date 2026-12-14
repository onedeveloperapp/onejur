// The firm's Google calendar of hearings (parity TB-055, TB-112): whether it is connected or stopped and why, and for
// who manages the firm, connecting it (or again). The events name nobody of a case, send no e-mail and invite nobody.
import { CalendarCheckIcon } from "@phosphor-icons/react/ssr";
import {
  readFirmCalendar,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
} from "../../../../../domains/tribunais/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { shownDay } from "../../../../../ui/time.ts";
import { ConnectCalendar } from "./connect-calendar.tsx";

export async function CalendarCard({ claims, said }: { claims: Claims; said: string | null }) {
  const calendar = await readFirmCalendar(claims).catch(() => undefined);
  if (calendar === undefined) return <CardFailed what={t("calendar.title")} />;
  if (calendar === null) return null;
  return (
    <Card id="agenda">
      <CardTitle icon={<CalendarCheckIcon size={22} aria-hidden />} hint={t("calendar.hint")}>
        {t("calendar.title")}
      </CardTitle>
      {said ? (
        <Notice tone={said === "ok" ? "success" : "warning"}>
          {said === "ok" ? t("calendar.connected") : refusal(said)}
        </Notice>
      ) : null}
      {calendar.state === "ok" && calendar.connected_at ? (
        <span>
          <Chip tone="success">{t("calendar.on", { day: shownDay(calendar.connected_at) })}</Chip>
        </span>
      ) : calendar.state === "lost" ? (
        <p className="text-text-primary m-0 text-sm">{t("calendar.lost")}</p>
      ) : (
        <p className="text-text-secondary-dark m-0 text-sm">{t("calendar.none")}</p>
      )}
      {calendar.can_manage && calendar.state !== "ok" ? (
        <ConnectCalendar
          words={{
            connect: calendar.state === "lost" ? t("calendar.reconnect") : t("calendar.connect"),
            going: t("calendar.going"),
            failed: t("error.failed"),
            unavailable: refusal("calendar_unavailable"),
          }}
        />
      ) : null}
    </Card>
  );
}
