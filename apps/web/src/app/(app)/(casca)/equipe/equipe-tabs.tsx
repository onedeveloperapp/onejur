// The tabs of the Equipe (parity TR-058): the Time for everybody of the firm; the Folha to who decides for the firm or
// reads the books (the database says who, api.team_frame); the Vagas to who sees a vacancy, added by the part of the
// vacancies. A tab nobody reads is not drawn, so a person with only the Time sees no tabs at all.
import Link from "next/link";
import { t, type TeamFrame } from "../../../../domains/equipe/index.ts";
import { cn } from "../../../../ui/cn.ts";

export type EquipeTab = "time" | "folha" | "vagas";

/** Whether who reads sees the payroll's tab: who decides for the firm, or who reads the books. */
export const seesPayroll = (frame: Pick<TeamFrame, "decides" | "books"> | null): boolean =>
  frame !== null && (frame.decides || ["view", "operate", "configure"].includes(frame.books));

export function EquipeTabs({
  current,
  frame,
  vagas = false,
}: {
  current: EquipeTab;
  frame: TeamFrame | null;
  /** Whether who reads sees a vacancy (the part of the vacancies says it). */
  vagas?: boolean;
}) {
  const tabs: { key: EquipeTab; href: string; label: string }[] = [
    { key: "time", href: "/equipe", label: t("pessoas.tab.time") },
  ];
  if (seesPayroll(frame)) tabs.push({ key: "folha", href: "/equipe/folha", label: t("pessoas.tab.folha") });
  // The vacancies, to who manages the firm, the partners and each interviewer of a vacancy (api.hiring_seen).
  if (vagas) tabs.push({ key: "vagas", href: "/equipe/vagas", label: t("vagas.tab") });
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={t("pessoas.tabs")} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === current ? "page" : undefined}
          className={cn(
            "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
            tab.key === current
              ? "border-primary bg-primary-tint text-text-primary"
              : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
