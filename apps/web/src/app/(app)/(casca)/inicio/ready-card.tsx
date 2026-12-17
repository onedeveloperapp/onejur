// "Deixe o escritório pronto" on the home (parity ID-028; the owner, 2026-11-03): for who manages the firm account,
// the firm's steps that a fact of the database decides, the done ones marked and each owed one opening its step of
// the setup. The profile (ID-035) and the scripts of the firm's own areas (ID-036) are OneJur's to write: their line
// is the firm's only when a draft waits for approval, the writing failed or an area has no script; while OneJur
// writes, or waits to write, they are said as OneJur's work and stay out of the count (ready.ts), so "x de y" counts
// only what the firm owes and its bar fills by what the firm does. Once no step is left the card is not drawn: that
// OneJur waits for the first case is said once, where the cases are (the home's empty "Casos em andamento"), never
// here as well, and never to a firm that already has cases. A person's own items (their WhatsApp, their
// registration) stay in "Esperando por você", where every member sees theirs.
import { CheckIcon, HourglassIcon, ListChecksIcon } from "@phosphor-icons/react/ssr";
import { identityWords as t, type FirmSetupStep, type SetupFacts } from "../../../../domains/identidade/index.ts";
import { AttentionList, type AttentionItem } from "../../../../ui/attention-list.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { firmSteps, oneJursNow, placeOf, readyShows, STEPS } from "./ready.ts";

function oneJurLine(step: FirmSetupStep, facts: SetupFacts): AttentionItem {
  const icon = <HourglassIcon size={18} />;
  if (step === "perfil" && facts.profile_state === "writing") {
    return { id: step, title: t("ready.perfil_writing"), line: t("ready.perfil_writing_line"), tone: "neutral", icon };
  }
  if (step === "perfil") return { id: step, title: t("ready.perfil_waits"), tone: "neutral", icon };
  if (facts.scripts_state === "writing") {
    return {
      id: step,
      title: t("ready.roteiros_writing"),
      line: t("ready.roteiros_writing_line"),
      tone: "neutral",
      icon,
    };
  }
  return { id: step, title: t("ready.roteiros_waits"), tone: "neutral", icon };
}

export function ReadyCard({ facts, lawyer }: { facts: SetupFacts; lawyer: boolean }) {
  if (!readyShows(facts)) return null;
  const owned = firmSteps(facts);
  const done = owned.filter((step) => facts.done[step]);
  const items: AttentionItem[] = STEPS.map((step): AttentionItem => {
    if (facts.done[step]) {
      return { id: step, title: t(`ready.${step}_done`), tone: "success", icon: <CheckIcon size={18} weight="bold" /> };
    }
    if (oneJursNow(step, facts)) return oneJurLine(step, facts);
    return {
      id: step,
      title:
        step === "perfil" && facts.profile_state === "failed"
          ? t("ready.perfil_failed")
          : step === "roteiros" && facts.scripts_state === "failed"
            ? t("ready.roteiros_failed")
            : step === "roteiros" && facts.scripts_state === "missing"
              ? t("ready.roteiros_missing")
              : t(`ready.${step}`),
      href: placeOf(step, lawyer),
      tone: "primary",
      icon: <ListChecksIcon size={18} />,
    };
  });
  return (
    <Card>
      <CardTitle aside={t("ready.progress", { done: done.length, total: owned.length })}>{t("ready.title")}</CardTitle>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={owned.length}
        aria-valuenow={done.length}
        aria-label={t("ready.title")}
        className="bg-grey-50 h-1.5 overflow-hidden rounded-full"
      >
        <div
          className="bg-primary h-full rounded-full"
          style={{ width: `${owned.length === 0 ? 100 : (done.length / owned.length) * 100}%` }}
        />
      </div>
      <AttentionList items={items} />
    </Card>
  );
}
