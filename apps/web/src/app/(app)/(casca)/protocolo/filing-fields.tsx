"use client";

// The filing's fields in a setup (parity TB-110; the owner of ONE, 2026-11-20, the three ways, and the canvas of the
// setup of the ways): the ways the firm allows, for who decides for it, and the person's way, one for every court's
// system they are asked about (the owner, 2026-12-17); the way in each system and the court login where OneJur's
// browser files with it sit folded under "Configurações avançadas", open by themselves where a system differs or was
// refused, and the extension's link once where they chose it. What is chosen lives with the flow that holds these
// fields, whose own button saves it; the court login and the extension's link act at once, outlined, each saying what
// came of it in its own line. An automated way turned on (by the firm, or by the person in a system where they did not
// have it) shows the risk on the court's screen to be read and acknowledged, one box for both where one person does
// both (parity TB-087).
import type { ReactNode } from "react";
import type { FilingTerm } from "../../../../domains/tribunais/index.ts";
import { ChoiceCard } from "../../../../ui/choice-card.tsx";
import { fillTemplate } from "../../../../ui/fill-template.ts";
import { SelectField } from "../../../../ui/select-field.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
import { automated, FilingRisk } from "./filing-risk.tsx";
import { CourtLogin, ExtensionLink, type QueueWords } from "./queue-acts.tsx";
import { offeredWays, shownWay, type Way } from "./ways.ts";

type System = "projudi" | "eproc" | "pje" | "esaj" | "outro";

export interface FilingFieldsSystem {
  key: string;
  court: string;
  system: System;
  name: string;
  screenWays: ("browser" | "extension")[];
  chosen: Way | null;
  /** Where the person's court login stands there, as a state only. */
  loginLine: string;
  connection: string | null;
}

export interface FilingFieldsData {
  /** The profile could be read: else the step says so and holds nothing. */
  read: boolean;
  testFirm: boolean;
  /** The person says the firm's ways here: who decides for it, in the firm's setup or while nobody said them. */
  firmForm: boolean;
  firmDecided: boolean;
  firmWays: Way[];
  lawyer: boolean;
  systems: FilingFieldsSystem[];
  extension: { link: string | null; line: string };
  /** The filing terms in force, folded beside the risk. */
  terms: { firm: FilingTerm | null; lawyer: FilingTerm | null };
}

/**
 * Who must say they are aware of the risk for what is on screen: the firm, where its draft turns on an automated way it
 * did not allow; the lawyer, where a system shows an automated way they did not have there. The flow asks the same.
 */
export function riskParts(
  data: FilingFieldsData,
  firmDraft: readonly Way[],
  ways: readonly Way[],
): ("firm" | "lawyer")[] {
  const parts: ("firm" | "lawyer")[] = [];
  if (data.firmForm && firmDraft.some((way) => automated(way) && !data.firmWays.includes(way))) parts.push("firm");
  if (data.lawyer && data.systems.some((system, at) => automated(ways[at] ?? "hand") && ways[at] !== system.chosen)) {
    parts.push("lawyer");
  }
  return parts;
}

export interface FilingFieldsWords {
  firmLegend: string;
  firmLead: string;
  /** "O escritório permite: {ways}." */
  firmChosen: string;
  notDecider: string;
  mineLegend: string;
  mineLead: string;
  /** For a lawyer whose courts have no system OneJur files on by its screen: by hand, and asked when one comes. */
  noSystems: string;
  /** "Configurações avançadas", the fold of the way and the login in each system. */
  advanced: string;
  /** "{count} sistemas com outra forma", and its one. */
  differs: string;
  differsOne: string;
  /** "... guardado em {saved} de {total} sistemas ...", while a system that files by OneJur's browser has none. */
  logins: string;
  loginTitle: string;
  extensionTitle: string;
  extensionDownload: string;
  testFirm: string;
  readFailed: string;
  queue: QueueWords;
}

const AUTOMATED = ["browser", "extension"] as const;

function Legend({ children }: { children: string }) {
  return <legend className="text-text-primary mb-2 text-base font-bold">{children}</legend>;
}

function Line({ children }: { children: ReactNode }) {
  return <p className="text-text-secondary-dark m-0 text-sm">{children}</p>;
}

export function FilingFields({
  data,
  words,
  firmDraft,
  onFirmToggle,
  drafts,
  onWay,
  common,
  onCommon,
  aware,
  onAware,
  errorAt,
}: {
  data: FilingFieldsData;
  words: FilingFieldsWords;
  /** The firm's ways as chosen on screen. */
  firmDraft: Way[];
  onFirmToggle: (way: "browser" | "extension", on: boolean) => void;
  drafts: Record<string, Way>;
  onWay: (key: string, way: Way) => void;
  /** The person's way for every system, and whether they changed it on screen. */
  common: { way: Way; changed: boolean };
  onCommon: (way: Way) => void;
  /** The person said they are aware of the risk of what they turn on. */
  aware: boolean;
  onAware: (aware: boolean) => void;
  /** A refusal said beside its field: "firm", "aware", or "way:<key>". */
  errorAt: (field: string) => string | null;
}) {
  if (!data.read) return <Line>{words.readFailed}</Line>;
  const firmWays = data.firmForm ? firmDraft : data.firmWays;
  const ways = data.systems.map((system) => shownWay(system, drafts[system.key], firmWays, common));
  const firmError = errorAt("firm");
  // The ways the person may choose for every system: the firm's, where at least one system offers it.
  const commonOffered: Way[] = [
    ...AUTOMATED.filter((way) => firmWays.includes(way) && data.systems.some((s) => s.screenWays.includes(way))),
    "hand",
  ];
  const everyWay = commonOffered.includes(common.way) ? common.way : "hand";
  const differs = data.systems.filter(
    (system, position) => ways[position] !== shownWay(system, undefined, firmWays, { way: everyWay, changed: true }),
  ).length;
  const refused = data.systems.some((system) => errorAt(`way:${system.key}`) !== null);
  const byBrowser = data.systems.filter((_, position) => ways[position] === "browser");
  const withLogin = byBrowser.filter((system) => system.connection !== null).length;
  // Folded settings only where a system offers a choice: with by hand alone, each line would repeat the one way.
  const choosing = data.systems.some((system) => offeredWays(system, firmWays).length > 1);
  const parts = riskParts(data, firmDraft, ways);
  const risk =
    parts.length > 0 ? (
      <FilingRisk
        parts={parts}
        name="ciencia"
        terms={[
          ...(parts.includes("firm") && data.terms.firm ? [data.terms.firm] : []),
          ...(parts.includes("lawyer") && data.terms.lawyer ? [data.terms.lawyer] : []),
        ]}
        aware={aware}
        onAware={onAware}
        error={errorAt("aware")}
        words={words.queue.risk}
      />
    ) : null;
  return (
    <>
      {data.testFirm ? <Line>{words.testFirm}</Line> : null}
      {data.firmForm ? (
        <fieldset className="flex flex-col gap-3">
          <Legend>{words.firmLegend}</Legend>
          <Line>{words.firmLead}</Line>
          <div className="flex flex-wrap gap-2">
            {AUTOMATED.map((way) => (
              <ToggleChip
                key={way}
                name={`forma-escritorio-${way}`}
                checked={firmDraft.includes(way)}
                onChange={(event) => onFirmToggle(way, event.target.checked)}
              >
                {words.queue.ways[way]}
              </ToggleChip>
            ))}
            <ToggleChip name="forma-escritorio-hand" checked disabled readOnly>
              {words.queue.ways.hand}
            </ToggleChip>
          </div>
          {firmError ? <Line>{firmError}</Line> : null}
        </fieldset>
      ) : data.firmDecided ? (
        <Line>
          {words.firmChosen.replace(
            "{ways}",
            new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" }).format(
              data.firmWays.map((way) => words.queue.ways[way]),
            ),
          )}
        </Line>
      ) : (
        <Line>{words.notDecider}</Line>
      )}
      {data.lawyer && data.systems.length === 0 ? (
        <Line>{words.noSystems}</Line>
      ) : data.lawyer ? (
        <>
          <fieldset className="flex flex-col gap-3">
            <Legend>{words.mineLegend}</Legend>
            <Line>{words.mineLead}</Line>
            <div className="flex flex-col gap-2">
              {commonOffered.map((way) => (
                <ChoiceCard
                  key={way}
                  name="forma-padrao"
                  value={way}
                  title={words.queue.ways[way]}
                  checked={everyWay === way}
                  onChange={() => onCommon(way)}
                />
              ))}
            </div>
          </fieldset>
          {byBrowser.length > withLogin ? (
            <Line>{fillTemplate(words.logins, { saved: withLogin, total: byBrowser.length })}</Line>
          ) : null}
          {choosing ? (
            <details open={differs > 0 || refused} className="border-grey-200 rounded-md border">
              <summary className="text-text-primary cursor-pointer px-4 py-3 text-sm font-semibold">
                {words.advanced}
                {differs > 0 ? (
                  <span className="text-text-muted font-normal">
                    {" · "}
                    {differs === 1 ? words.differsOne : fillTemplate(words.differs, { count: differs })}
                  </span>
                ) : null}
              </summary>
              <div className="flex flex-col gap-4 px-4 pb-4">
                {data.systems.map((system, position) => {
                  const offered = offeredWays(system, firmWays);
                  const way = ways[position] ?? "hand";
                  const error = errorAt(`way:${system.key}`);
                  return (
                    <div
                      key={system.key}
                      className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0"
                    >
                      {offered.length > 1 ? (
                        <SelectField
                          name={`forma-${system.key}`}
                          label={system.name}
                          value={way}
                          options={offered.map((option) => ({ value: option, label: words.queue.ways[option] }))}
                          onChange={(event) => onWay(system.key, event.target.value as Way)}
                          error={error}
                          className="max-w-md"
                        />
                      ) : (
                        <div className="flex flex-col gap-1">
                          <p className="text-text-primary m-0 text-sm font-semibold">{system.name}</p>
                          <Line>{words.queue.ways.hand}</Line>
                          {error ? <Line>{error}</Line> : null}
                        </div>
                      )}
                      {way === "browser" ? (
                        <section className="flex flex-col gap-2">
                          <h3 className="text-text-primary m-0 text-sm font-semibold">{words.loginTitle}</h3>
                          <Line>{system.loginLine}</Line>
                          <CourtLogin
                            court={system.court}
                            system={system.system}
                            connection={system.connection}
                            words={words.queue}
                            outlined
                          />
                        </section>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </details>
          ) : null}
          {ways.includes("extension") ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-text-primary m-0 text-sm font-semibold">{words.extensionTitle}</h3>
              <Line>{data.extension.line}</Line>
              {data.extension.link ? null : (
                <a
                  className="text-primary self-start text-sm font-semibold"
                  href="/extensao/onejur-extensao.zip"
                  download
                >
                  {words.extensionDownload}
                </a>
              )}
              <ExtensionLink link={data.extension.link} words={words.queue} />
            </section>
          ) : null}
        </>
      ) : null}
      {risk}
    </>
  );
}
