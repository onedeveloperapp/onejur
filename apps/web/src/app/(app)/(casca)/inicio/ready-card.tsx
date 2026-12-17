// "Deixe o escritório pronto" on the home (parity ID-028; the owner, 2026-11-03): for who manages the firm account,
// the firm's steps that a fact of the database decides, the done ones marked and each owed one opening its step of
// the setup, then what OneJur does by itself, said as its own work: it waits for the first case. A person's own items
// (their WhatsApp, their registration) stay in "Esperando por você", where every member sees theirs. Until cases
// arrive (F3), the last line stays once every step is done; it waits only once the firm's WhatsApp is linked (the
// step "Canais"), since the case comes by it. The profile (ID-035) is OneJur's to write: its line is the
// firm's only when a draft waits for approval or the writing failed, and says OneJur's work while it writes; the
// scripts of the firm's own areas (ID-036) the same way, and the firm's when an area has none in force.
import { CheckIcon, HourglassIcon, ListChecksIcon } from "@phosphor-icons/react/ssr";
import { identityWords as t, type FirmSetupStep, type SetupFacts } from "../../../../domains/identidade/index.ts";
import { AttentionList, type AttentionItem } from "../../../../ui/attention-list.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";

const STEPS: readonly FirmSetupStep[] = [
  "assina",
  "escritorio",
  "operacao",
  "equipe",
  "protocolo",
  "perfil",
  "roteiros",
  "assinatura",
  "canais",
];

/** The kinds of attention this card already shows, left out of the list beside it so nothing is said twice. */
export const READY_KINDS = [
  "core.setup_signer",
  "core.setup_office",
  "core.setup_operation",
  "core.setup_team",
  "core.setup_filing",
  "core.setup_personality",
  "core.setup_area_scripts",
  "core.setup_signature",
  "core.setup_channel",
];

/** Where each owed step is answered: who signs in the person's own step when they advocate, else in the team's. */
function placeOf(step: FirmSetupStep, lawyer: boolean): string {
  if (step === "assina") return lawyer ? "/configurar?passo=voce" : "/configurar?passo=equipe";
  return `/configurar?passo=${step}`;
}

export function ReadyCard({ facts, lawyer }: { facts: SetupFacts; lawyer: boolean }) {
  const done = STEPS.filter((step) => facts.done[step]);
  if (done.length === STEPS.length) {
    return (
      <Card>
        <CardTitle icon={<HourglassIcon size={20} />}>{t("ready.waits")}</CardTitle>
        <p className="text-text-secondary-dark text-sm">{t("ready.waits_line")}</p>
      </Card>
    );
  }
  const items: AttentionItem[] = [
    ...STEPS.map((step): AttentionItem => {
      const isDone = Boolean(facts.done[step]);
      if (isDone) {
        return {
          id: step,
          title: t(`ready.${step}_done`),
          tone: "success",
          icon: <CheckIcon size={18} weight="bold" />,
        };
      }
      if (step === "perfil" && facts.profile_state === "writing") {
        const line = t("ready.perfil_writing_line");
        return { id: step, title: t("ready.perfil_writing"), line, tone: "neutral", icon: <HourglassIcon size={18} /> };
      }
      if (step === "perfil" && facts.profile_state === "waits_operation") {
        return { id: step, title: t("ready.perfil_waits"), tone: "neutral", icon: <HourglassIcon size={18} /> };
      }
      if (step === "roteiros" && facts.scripts_state === "writing") {
        const line = t("ready.roteiros_writing_line");
        return {
          id: step,
          title: t("ready.roteiros_writing"),
          line,
          tone: "neutral",
          icon: <HourglassIcon size={18} />,
        };
      }
      if (step === "roteiros" && (facts.scripts_state === "waits_profile" || facts.scripts_state === "none")) {
        return { id: step, title: t("ready.roteiros_waits"), tone: "neutral", icon: <HourglassIcon size={18} /> };
      }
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
    }),
    // OneJur waits for the first case only once a WhatsApp of the firm can bring it: before, the channel's own line
    // says what is missing, and "it arrives by the firm's WhatsApp" would promise a case that cannot come.
    ...(facts.done.canais
      ? [
          {
            id: "waits",
            title: t("ready.waits"),
            line: t("ready.waits_line"),
            tone: "neutral" as const,
            icon: <HourglassIcon size={18} />,
          },
        ]
      : []),
  ];
  return (
    <Card>
      <CardTitle aside={t("ready.progress", { done: done.length, total: STEPS.length })}>{t("ready.title")}</CardTitle>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={STEPS.length}
        aria-valuenow={done.length}
        aria-label={t("ready.title")}
        className="bg-grey-50 h-1.5 overflow-hidden rounded-full"
      >
        <div className="bg-primary h-full rounded-full" style={{ width: `${(done.length / STEPS.length) * 100}%` }} />
      </div>
      <AttentionList items={items} />
    </Card>
  );
}
