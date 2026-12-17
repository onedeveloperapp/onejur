// Módulos (parity ID-044, PX-007): the modules the firm has, with since when and what each covers; the ones out that it
// does not have; and the ones to come. Nothing is bought here: the operator gives the one the firm contracted (D8).
// This is the one page that shows a module to a firm that does not have it (the owner, 2026-12-05). A module the firm
// has leads to its cases (/casos?modulo=), the choice that shows a module's work.
import {
  CaretRightIcon,
  CubeIcon,
  CubeTransparentIcon,
  HourglassIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  billingDay,
  billingWords as t,
  readModules,
  type FirmModuleLine,
} from "../../../../../domains/escritorio/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";

export const metadata = { title: t("modules.title") };

function Lines({ modules, cases = false }: { modules: readonly FirmModuleLine[]; cases?: boolean }) {
  return (
    <ul className="flex flex-col">
      {modules.map((module) => (
        <li
          key={module.key}
          className="border-grey-100 flex flex-col gap-1 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
        >
          <span className="text-text-primary font-semibold">{module.name}</span>
          {module.covers ? <span className="text-text-secondary-dark text-sm">{module.covers}</span> : null}
          {module.given_at ? (
            <span className="text-text-muted text-sm">
              {t("modules.since", { day: billingDay(module.given_at.toISOString()) })}
            </span>
          ) : null}
          {cases ? (
            <Link
              href={`/casos?modulo=${encodeURIComponent(module.key)}`}
              className="text-primary hover:text-primary-strong inline-flex items-center gap-1 self-start text-sm font-semibold"
            >
              {t("modules.cases")}
              <CaretRightIcon size={16} aria-hidden />
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default async function ModulesPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readModules(claims).catch(() => null);
  const header = <PageHeader title={t("modules.title")} hint={t("modules.hint")} />;
  if (!read?.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("modules.what")} />
      </>
    );
  }
  const has = read.modules.filter((module) => module.given_at);
  const out = read.modules.filter((module) => !module.given_at && module.state === "available");
  const soon = read.modules.filter((module) => !module.given_at && module.state === "coming_soon");
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<CubeIcon size={22} aria-hidden />}>{t("modules.has")}</CardTitle>
        {has.length > 0 ? (
          <Lines modules={has} cases />
        ) : (
          <EmptyState
            icon={<CubeTransparentIcon size={32} aria-hidden />}
            title={t("modules.none")}
            line={t("modules.none_line")}
          />
        )}
      </Card>
      {out.length > 0 ? (
        <Card>
          <CardTitle icon={<PlusCircleIcon size={22} aria-hidden />}>{t("modules.out")}</CardTitle>
          <p className="text-text-muted text-sm">{t("modules.out_line")}</p>
          <Lines modules={out} />
        </Card>
      ) : null}
      {soon.length > 0 ? (
        <Card>
          <CardTitle icon={<HourglassIcon size={22} aria-hidden />}>{t("modules.soon")}</CardTitle>
          <Lines modules={soon} />
        </Card>
      ) : null}
      <LiveTopics topics={["configuracao"]} />
    </>
  );
}
