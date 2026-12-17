// What is provisional in OneJur (docs/temporario.json; parity OP-A20): each stand-in, wait or screen for now, with who
// ends it, what ends it and the day to look at it again, the ones whose day has come first. Read from the repository
// the app was built from.
import { HourglassIcon } from "@phosphor-icons/react/ssr";
import register from "../../../../../../docs/temporario.json" with { type: "json" };
import { operatorWords as t } from "../../../domains/operador/index.ts";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { Chip } from "../../../ui/chip.tsx";

const OWNERS = { dono: "provisional.dono", usuario: "provisional.usuario", sessao: "provisional.sessao" } as const;

function day(iso: string): string {
  return iso.split("-").reverse().join("/");
}

export function ProvisionalCard() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const entries = [...register.entries].sort((a, b) => a.review_on.localeCompare(b.review_on));
  const late = entries.filter((entry) => entry.review_on < today).length;
  if (entries.length === 0) return null;
  return (
    <Card>
      <CardTitle
        icon={<HourglassIcon size={22} aria-hidden />}
        hint={t("provisional.hint")}
        aside={
          late > 0 ? (
            <Chip tone="warning">
              {late === 1 ? t("provisional.late_one") : t("provisional.late", { count: late })}
            </Chip>
          ) : undefined
        }
      >
        {t("provisional.title")}
      </CardTitle>
      <details>
        <summary className="text-primary-strong w-fit cursor-pointer text-sm font-semibold">
          {entries.length === 1 ? t("provisional.show_one") : t("provisional.show", { count: entries.length })}
        </summary>
        <ul className="mt-3 flex flex-col">
          {entries.map((entry) => (
            <li key={entry.id} className="border-grey-100 flex flex-col gap-1 border-t py-3 first:border-t-0">
              <span className="text-text-primary text-sm">{entry.what}</span>
              <span className="text-text-muted text-sm">{t("provisional.ends", { when: entry.ends_when })}</span>
              <span className="flex flex-wrap items-center gap-2">
                <Chip>{t(OWNERS[entry.owner as keyof typeof OWNERS])}</Chip>
                <Chip tone={entry.review_on < today ? "warning" : "neutral"}>
                  {t("provisional.review", { day: day(entry.review_on) })}
                </Chip>
              </span>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}
