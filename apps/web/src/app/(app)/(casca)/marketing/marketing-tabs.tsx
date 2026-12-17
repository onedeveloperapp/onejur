// The tabs of Marketing (docs/PLANO.md F12): the Funil, the Remarketing, the Segments, the Results, the Conteúdo, the
// Site and the Radar, each a page of its own, for everybody of the firm who reads the Funil (the Results say to who does
// not read the books why not). The area and the month go with a tab, so moving between them keeps what the person chose.
import Link from "next/link";
import { marketingWords as t } from "../../../../domains/marketing/index.ts";
import { cn } from "../../../../ui/cn.ts";

export type MarketingTab = "funil" | "remarketing" | "segmentos" | "resultados" | "conteudo" | "site" | "radar";

export function MarketingTabs({
  current,
  area,
  month,
}: {
  current: MarketingTab;
  area: string | null;
  month: string | null;
}) {
  const query = new URLSearchParams();
  if (area) query.set("area", area);
  if (month) query.set("mes", month);
  const tail = query.size > 0 ? `?${query.toString()}` : "";
  const tabs: { key: MarketingTab; label: string }[] = [
    { key: "funil", label: t("tabs.funnel") },
    { key: "remarketing", label: t("tabs.remarketing") },
    { key: "segmentos", label: t("tabs.segments") },
    { key: "resultados", label: t("tabs.results") },
    { key: "conteudo", label: t("tabs.content") },
    { key: "site", label: t("tabs.site") },
    { key: "radar", label: t("tabs.radar") },
  ];
  return (
    <nav aria-label={t("tabs.label")} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={`/marketing/${tab.key}${tail}`}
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
