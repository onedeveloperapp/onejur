// Configurações da plataforma (parity OP-025; rule 4): the numbers the platform reads as data, in groups, each changed
// on its own within its range and said by whom and when it last changed, and where OneJur's own support answers
// (parity ID-069). Any other key changes by a migration, beside the code that reads it. /admin/site, of F8, takes the
// site's stage and the company that runs OneJur.
import {
  NUMBER_SETTINGS,
  operatorRefusals,
  operatorWords as t,
  readSettings,
  SETTING_GROUPS,
  type SettingRow,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { NumberForm, SupportForm, type SettingWords } from "./setting-forms.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("config.title") };

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

function words(): SettingWords {
  return {
    save: t("config.save"),
    saving: t("config.saving"),
    saved: t("config.saved"),
    failed: t("error.failed"),
    errors: operatorRefusals(["setting_invalid", "setting_unknown", "support_whatsapp_invalid", "email_invalid"]),
  };
}

/** "De 1 a 60 · Mudado por Ana em 11/12/2026." */
function hintOf(row: SettingRow, min: number, max: number): string {
  const range = t("config.range", { min, max });
  if (!row.updated_at || !row.updated_by_name) return range;
  return `${range} · ${t("config.changed_by", { name: row.updated_by_name, day: DAY.format(row.updated_at) })}`;
}

export default async function SettingsConsole() {
  const claims = await currentClaims();
  const read = claims ? await readSettings(claims).catch(() => null) : null;
  const header = <PageHeader title={t("config.title")} hint={t("config.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("config.title")} what={t("config.what")} />
      </>
    );
  }
  const rows = new Map(read.settings.map((row) => [row.key, row]));
  const support = (rows.get("support")?.value ?? {}) as { whatsapp?: string; email?: string };
  return (
    <>
      {header}
      <Card>
        <CardTitle>{t("config.channels")}</CardTitle>
        <p className="text-text-muted text-sm">{t("config.channels_line")}</p>
        <SupportForm
          whatsapp={support.whatsapp ?? ""}
          email={support.email ?? ""}
          labels={{ whatsapp: t("config.whatsapp"), email: t("config.email") }}
          words={words()}
        />
      </Card>
      {SETTING_GROUPS.map((group) => (
        <Card key={group}>
          <CardTitle>{t(`config.group.${group}`)}</CardTitle>
          {group === "alerts" ? <p className="text-text-muted text-sm">{t("config.alerts_line")}</p> : null}
          <div className="flex flex-col">
            {NUMBER_SETTINGS.filter((one) => one.group === group).map((one) => {
              const row = rows.get(one.key);
              if (!row || typeof row.value !== "number") return null;
              return (
                <NumberForm
                  key={one.key}
                  settingKey={one.key}
                  label={t(`config.key.${one.key}`)}
                  hint={hintOf(row, one.min, one.max)}
                  value={row.value}
                  min={one.min}
                  max={one.max}
                  words={words()}
                />
              );
            })}
          </div>
        </Card>
      ))}
    </>
  );
}
