// The setups (parity ID-027 to ID-030): who manages the firm account answers the firm's, in steps, the second factor
// first (the gate already asked it); anybody else answers their own. The home opens here while the setup was never
// answered; "Continuar depois" and "Concluir" open the home, which reminds of what is left. "?passo=" opens a step,
// as each reminder of the home and of the bell does. The page follows the database (configuracao, equipe): the step
// "Perfil" shows OneJur's writing of the firm's profile as it goes, and the draft once it is there, and the step
// "Roteiros" the scripts of the firm's own areas the same way.
import { UFS } from "@onejur/fields";
import {
  identityWords as t,
  readSetup,
  type AreaScripts,
  type BarRegistration,
  type FirmProfile,
  type Personality,
  type SetupFacts,
  type TeamPerson,
} from "../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import { functionOptions } from "../equipe/team-parts.tsx";
import { brandData } from "../settings/escritorio/brand-words.ts";
import { letterheadData } from "../settings/escritorio/letterhead-words.ts";
import { SetupFlow, type SetupData } from "./setup-flow.tsx";
import { SETUP_KEYS, type SetupStepKey } from "./setup-steps.ts";
import { setupWords } from "./setup-words.ts";

export const metadata = { title: t("setup.title_firm") };

const LAWYER = new Set(["socio", "advogado"]);

function officeOf(firm: FirmProfile | null): SetupData["office"] {
  return {
    name: firm?.name ?? "",
    postalCode: firm?.postal_code ?? "",
    street: firm?.street ?? "",
    number: firm?.number ?? "",
    complement: firm?.complement ?? "",
    district: firm?.district ?? "",
    city: firm?.city ?? "",
    uf: firm?.uf ?? "",
    email: firm?.email ?? "",
    societyUf: firm?.society_uf ?? "",
    societyNumber: firm?.society_number ?? "",
  };
}

function operationOf(facts: SetupFacts, registrations: BarRegistration[], firm: FirmProfile | null) {
  const operation = facts.operation;
  const answered = Boolean(operation?.answered_at);
  // Before an answer, the states of the person's registrations and of the office are marked, to be checked.
  const suggestion = [...new Set([...registrations.map((r) => r.uf), ...(firm?.uf ? [firm.uf] : [])])];
  return {
    states: answered ? (operation?.states ?? []) : suggestion,
    suggested: !answered && suggestion.length > 0,
    channels: operation?.channels ?? [],
    monthlyCases: operation?.monthly_cases ?? null,
    hoursFrom: operation?.hours_from ?? "",
    hoursTo: operation?.hours_to ?? "",
    saturdays: operation?.saturdays ?? false,
    previousSystem: operation?.previous_system ?? null,
    keepsFinance: operation?.keeps_finance ?? null,
  } satisfies SetupData["operation"];
}

function profileOf(facts: SetupFacts, personality: Personality | null): SetupData["profile"] {
  const draft = personality?.draft ?? null;
  const approved = personality?.approved ?? null;
  const version = draft ?? approved;
  return {
    state: facts.profile_state,
    shown: version
      ? {
          id: version.id,
          draft: version === draft,
          profile: version.profile,
          examples: version.examples,
          approvedDay: version === approved ? shownDay(version.at) : null,
        }
      : null,
    failed: personality?.writing?.status === "failed",
    siteRead: personality?.siteRead ?? false,
  };
}

function scriptsOf(facts: SetupFacts, scripts: AreaScripts[]): SetupData["scripts"] {
  return {
    waits: facts.scripts_state === "waits_profile" ? "profile" : facts.scripts_state === "none" ? "none" : null,
    treatment: scripts[0]?.treatment ?? "voce",
    areas: scripts.map((area) => ({
      id: area.areaId,
      name: area.name,
      covers: area.covers,
      draft: area.draft
        ? {
            id: area.draft.id,
            version: area.draft.version,
            script: area.draft.script,
            change: area.draft.requestedChange,
          }
        : null,
      published: area.published
        ? {
            id: area.published.id,
            version: area.published.version,
            script: area.published.script,
            day: shownDay(area.published.at),
          }
        : null,
      writing: area.writing?.status ?? null,
    })),
  };
}

function startOf(asked: string | undefined, keys: readonly SetupStepKey[], done: SetupData["done"]): SetupStepKey {
  if (asked && (keys as readonly string[]).includes(asked)) return asked as SetupStepKey;
  return keys.find((key) => !done[key]) ?? keys[1] ?? "seguranca";
}

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ passo?: string }> }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readSetup(claims).catch(() => null);
  const facts = read?.viewer.ok ? read.facts : null;
  const me: TeamPerson | undefined = read?.people.find((person) => person.is_me);
  if (!read || !facts || !me || !read.profile) {
    return (
      <>
        <PageHeader title={t("setup.title_firm")} />
        <CardFailed what={t("setup.what")} />
      </>
    );
  }
  const firmFlow = facts.manages;
  const lawyer = LAWYER.has(me.firm_function);
  const keys = SETUP_KEYS[firmFlow ? "firm" : "person"];
  const done: SetupData["done"] = {
    seguranca: true,
    voce: read.profile.whatsapp !== null && (!lawyer || read.registrations.length > 0),
    escritorio: Boolean(facts.done.escritorio),
    operacao: Boolean(facts.done.operacao),
    equipe: Boolean(facts.done.equipe),
    perfil: Boolean(facts.done.perfil),
    roteiros: Boolean(facts.done.roteiros),
  };
  const lawAreas = new Map(facts.law_areas.map((area) => [area.key, area]));
  const active = facts.areas;
  const data: SetupData = {
    kind: firmFlow ? "firm" : "person",
    start: startOf((await searchParams).passo, keys, done),
    done,
    me: {
      id: me.user_id,
      lawyer,
      decides: facts.decides,
      whatsapp: read.profile.whatsapp,
      registrations: read.registrations.map((r) => ({ uf: r.uf, number: r.number })),
      signs: me.signs,
    },
    office: officeOf(read.firm),
    brand: brandData(read.brand),
    letterhead: letterheadData(read.letterhead, read.brand),
    operation: operationOf(facts, read.registrations, read.firm),
    areas: {
      offered: facts.law_areas.map((area) => ({ key: area.key, name: area.name })),
      chosen: active.flatMap((area) => (area.law_area && lawAreas.has(area.law_area) ? [area.law_area] : [])),
      fixed: active.flatMap((area) => (area.source === "module" && area.law_area ? [area.law_area] : [])),
      own: active.flatMap((area) => (area.law_area ? [] : [area.name])),
      max: facts.areas_max,
    },
    team: {
      worksAlone: facts.operation?.team_answered_at ? (facts.operation.works_alone ?? null) : null,
      controladoria: facts.operation?.controladoria ?? null,
      lawyers: read.people
        .filter((person) => !person.is_me && LAWYER.has(person.firm_function) && person.registered)
        .map((person) => ({ id: person.user_id, name: person.display_name ?? "", signs: person.signs })),
      people: read.people.filter((person) => !person.is_me).map((person) => person.display_name ?? person.email ?? ""),
      open: read.invitations.map((invitation) => invitation.email),
    },
    profile: profileOf(facts, read.personality),
    scripts: scriptsOf(facts, read.scripts),
    ufs: [...UFS],
    functions: functionOptions(),
  };
  return (
    <>
      <PageHeader
        title={firmFlow ? t("setup.title_firm") : t("setup.title_person")}
        hint={firmFlow ? t("setup.hint_firm") : t("setup.hint_person")}
      />
      {read.viewer.visit ? <Notice tone="info">{t("setup.in_visit")}</Notice> : null}
      <SetupFlow data={data} words={setupWords()} />
      <LiveTopics topics={["configuracao", "equipe", "documentos"]} />
    </>
  );
}
