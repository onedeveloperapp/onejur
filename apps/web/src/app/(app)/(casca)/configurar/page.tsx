// The setups (parity ID-027 to ID-030): who manages the firm account answers the firm's, in steps, the second factor
// first (the gate already asked it); anybody else answers their own. The home opens here while the setup was never
// answered; "Continuar depois" and "Concluir" open the home, which reminds of what is left. "?passo=" opens a step,
// as each reminder of the home and of the bell does. The page follows the database (configuracao, equipe): the step
// "Perfil" shows OneJur's writing of the firm's profile as it goes, and the draft once it is there, and the step
// "Roteiros" the scripts of the firm's own areas the same way. "Assinatura" connects the firm's signature account with
// the fields and acts of Conexões, says what the client signs with the library's panel to send the firm's own papers
// (its own read, failing alone), and asks the fees for every case where the firm keeps its books here; "Canais", the
// last, draws Conexões' own WhatsApp card, read by itself (the
// owner, 2026-11-20: the channel is the setup's last step).
import { UFS } from "@onejur/fields";
import {
  identityWords as t,
  readFirmConnections,
  readSetup,
  type BarRegistration,
  type FirmProfile,
  type Personality,
  type SetupFacts,
  type TeamPerson,
} from "../../../../domains/identidade/index.ts";
import { mergeAreaProposals } from "@onejur/rules/areas";
import { readMoneySettings } from "../../../../domains/financeiro/index.ts";
import { iaHas, iaWords, readFirmAutonomy, type AutonomyRow } from "../../../../domains/ia/index.ts";
import {
  readFilingProfile,
  readFirmXray,
  type FilingProfile,
  type FirmXrayRow,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import { functionOptions } from "../equipe/team-parts.tsx";
import type { FilingFieldsData } from "../protocolo/filing-fields.tsx";
import { extensionLineOf, loginLineOf } from "../protocolo/queue-words.ts";
import { brandData } from "../settings/escritorio/brand-words.ts";
import { letterheadData } from "../settings/escritorio/letterhead-words.ts";
import { officeRead, officeValues } from "../settings/escritorio/office-words.ts";
import { signatureOf } from "../settings/conexoes/signature-card.tsx";
import { WhatsappCard } from "../settings/conexoes/whatsapp-card.tsx";
import { feesData } from "./fees-data.ts";
import { scriptsData } from "./scripts-data.ts";
import { SetupFlow, type SetupData } from "./setup-flow.tsx";
import { SetupPapers } from "./setup-papers.tsx";
import { setupKeys, type SetupStepKey } from "./setup-steps.ts";
import { setupWords } from "./setup-words.ts";

export const metadata = { title: t("setup.title_firm") };

const LAWYER = new Set(["socio", "advogado"]);

function operationOf(
  facts: SetupFacts,
  registrations: BarRegistration[],
  firm: FirmProfile | null,
  people: TeamPerson[],
) {
  const operation = facts.operation;
  const answered = Boolean(operation?.answered_at);
  // Before an answer, the states of the person's registrations and of the office are marked, to be checked.
  const suggestion = [...new Set([...registrations.map((r) => r.uf), ...(firm?.uf ? [firm.uf] : [])])];
  return {
    states: answered ? (operation?.states ?? []) : suggestion,
    suggested: !answered && suggestion.length > 0,
    barUfs: [...new Set(people.flatMap((person) => person.bar_ufs ?? []))],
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

/**
 * The step "Como o escritório protocola" / "Como você protocola" (parity TB-110): the firm's ways are asked here of who
 * decides for the firm, in the firm's setup or, in their own, while nobody said them; a partner's or a lawyer's own way
 * in each system they are asked about.
 */
function filingOf(profile: FilingProfile | null, firmFlow: boolean): FilingFieldsData {
  if (!profile) {
    return {
      read: false,
      testFirm: false,
      firmForm: false,
      firmDecided: false,
      firmWays: [],
      lawyer: false,
      systems: [],
      extension: { link: null, line: "" },
      terms: { firm: null, lawyer: null },
    };
  }
  return {
    read: true,
    testFirm: profile.test_firm,
    firmForm: profile.can_decide && (firmFlow || !profile.firm_decided),
    firmDecided: profile.firm_decided,
    firmWays: profile.firm_ways,
    lawyer: profile.lawyer,
    systems: profile.systems.map((system) => ({
      key: system.key,
      court: system.court,
      system: system.system,
      name: system.name,
      screenWays: system.screen_ways,
      chosen: system.chosen,
      loginLine: loginLineOf(system.login),
      connection: system.login?.connection ?? null,
    })),
    extension: { link: profile.extension?.link ?? null, line: extensionLineOf(profile.extension) },
    terms: profile.terms,
  };
}

/** A lawyer's own acts that OneJur may do alone (IA-019), the ones who decides for the firm may change. */
function lawyerActsOf(rows: AutonomyRow[]): SetupData["lawyerFiling"]["acts"] {
  return rows
    .filter((row) => row.lawyer_act && row.can_change && !row.held && row.modes.includes("approval"))
    .sort((a, b) => a.position - b.position)
    .map((row) => {
      const key = `decision.${row.key}.title`;
      return { key: row.key, title: iaHas(key) ? iaWords(key as never) : row.key, auto: row.mode === "auto" };
    });
}

function startOf(asked: string | undefined, keys: readonly SetupStepKey[], done: SetupData["done"]): SetupStepKey {
  if (asked && (keys as readonly string[]).includes(asked)) return asked as SetupStepKey;
  return keys.find((key) => !done[key]) ?? keys[1] ?? "seguranca";
}

/**
 * What OneJur read of the DJEN for the areas (TB-035), for a firm that has not chosen its own: reading while any
 * registration is, the areas of all read summed; nothing read yet when no registration was asked.
 */
function xrayOf(rows: FirmXrayRow[] | null): SetupData["areas"]["xray"] {
  if (rows === null) return null;
  if (rows.length === 0) return { state: "none", lawsuits: 0, proposal: [] };
  if (rows.some((row) => row.state === "asked")) return { state: "reading", lawsuits: 0, proposal: [] };
  const read = rows.filter((row) => row.state === "read");
  if (read.length === 0) return { state: "failed", lawsuits: 0, proposal: [] };
  return {
    state: "read",
    lawsuits: read.reduce((sum, row) => sum + (row.lawsuits ?? 0), 0),
    proposal: mergeAreaProposals(read.map((row) => row.areas as Parameters<typeof mergeAreaProposals>[0][number])).map(
      (item) => ({ area: item.area, lawsuits: item.lawsuits, proposed: item.proposed }),
    ),
  };
}

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ passo?: string }> }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const [read, filingRead, xrayRows, connectionsRead, moneyRead, autonomyRead] = await Promise.all([
    readSetup(claims).catch(() => null),
    readFilingProfile(claims).catch(() => null),
    readFirmXray(claims).catch(() => null),
    readFirmConnections(claims).catch(() => null),
    readMoneySettings(claims).catch(() => null),
    readFirmAutonomy(claims).catch(() => null),
  ]);
  const connections = connectionsRead?.viewer.ok ? connectionsRead.connections : null;
  const profile = filingRead?.viewer.ok ? filingRead.profile : null;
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
  const keys = setupKeys(firmFlow ? "firm" : "person", lawyer);
  const filing = filingOf(profile, firmFlow);
  // Done by the facts of the database (private.setup_owed): the firm's ways said, and a lawyer's own way said once, or
  // not owed where no court of theirs has a system OneJur files on by its screen.
  const filingDone =
    profile !== null &&
    (firmFlow ? Boolean(facts.done.protocolo) : !filing.firmForm || profile.firm_decided) &&
    (!lawyer || profile.said || !profile.owed);
  const done: SetupData["done"] = {
    seguranca: true,
    voce: read.profile.whatsapp !== null && (!lawyer || read.registrations.length > 0),
    escritorio: Boolean(facts.done.escritorio),
    operacao: Boolean(facts.done.operacao),
    equipe: Boolean(facts.done.equipe),
    protocolo: filingDone,
    perfil: Boolean(facts.done.perfil),
    roteiros: Boolean(facts.done.roteiros),
    assinatura: Boolean(facts.done.assinatura),
    canais: Boolean(facts.done.canais),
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
    office: officeValues(read.firm),
    officeRead: officeRead(read.firm),
    brand: brandData(read.brand),
    letterhead: letterheadData(read.letterhead, read.brand),
    operation: operationOf(facts, read.registrations, read.firm, read.people),
    areas: {
      offered: facts.law_areas.map((area) => ({ key: area.key, name: area.name })),
      chosen: active.flatMap((area) => (area.law_area && lawAreas.has(area.law_area) ? [area.law_area] : [])),
      fixed: active.flatMap((area) => (area.source === "module" && area.law_area ? [area.law_area] : [])),
      own: active.flatMap((area) => (area.law_area ? [] : [area.name])),
      max: facts.areas_max,
      xray: active.some((area) => area.source !== "module") ? null : xrayOf(xrayRows),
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
    scripts: scriptsData(facts, read.scripts),
    filing,
    signature: connections ? signatureOf(connections) : null,
    lawyerFiling: {
      cpf: lawyer ? (profile?.my_cpf ?? null) : null,
      askCpf: lawyer && profile !== null && !profile.my_cpf,
      acts: firmFlow && autonomyRead?.viewer.ok ? lawyerActsOf(autonomyRead.decisions) : [],
    },
    fees:
      firmFlow && moneyRead?.viewer.ok ? feesData(moneyRead.settings, facts.operation?.keeps_finance ?? null) : null,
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
      <SetupFlow
        data={data}
        words={setupWords()}
        papers={firmFlow ? <SetupPapers claims={claims} /> : null}
        channel={
          firmFlow ? (
            <WhatsappCard
              claims={claims}
              words={{
                back: t("settings.back"),
                confirm: t("settings.confirm"),
                save: t("settings.save"),
                working: t("settings.working"),
                failed: t("error.failed"),
              }}
            />
          ) : null
        }
      />
      <LiveTopics
        topics={[
          "configuracao",
          "equipe",
          "documentos",
          "protocolo",
          "conexoes",
          "conversas",
          "biblioteca",
          "financeiro",
        ]}
      />
    </>
  );
}
