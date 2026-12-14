"use client";

// The filing's fields in a setup (parity TB-110; the owner of ONE, 2026-11-20, the three ways, and the canvas of the
// setup of the ways): the ways the firm allows, for who decides for it, and the person's way in each court's system
// they are asked about, with their court login where OneJur's browser files with it and the extension's link once
// where they chose it. What is chosen lives with the flow that holds these fields, whose own button saves it; the
// court login and the extension's link act at once, outlined, each saying what came of it in its own line.
import type { ReactNode } from "react";
import { SelectField } from "../../../../ui/select-field.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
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
}

export interface FilingFieldsWords {
  firmLegend: string;
  firmLead: string;
  /** "O escritório permite: {ways}." */
  firmChosen: string;
  notDecider: string;
  mineLegend: string;
  mineLead: string;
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
  errorAt,
}: {
  data: FilingFieldsData;
  words: FilingFieldsWords;
  /** The firm's ways as chosen on screen. */
  firmDraft: Way[];
  onFirmToggle: (way: "browser" | "extension", on: boolean) => void;
  drafts: Record<string, Way>;
  onWay: (key: string, way: Way) => void;
  /** A refusal said beside its field: "firm", or "way:<key>". */
  errorAt: (field: string) => string | null;
}) {
  if (!data.read) return <Line>{words.readFailed}</Line>;
  const firmWays = data.firmForm ? firmDraft : data.firmWays;
  const ways = data.systems.map((system) => shownWay(system, drafts[system.key], firmWays));
  const firmError = errorAt("firm");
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
      {data.lawyer ? (
        <fieldset className="flex flex-col gap-4">
          <Legend>{words.mineLegend}</Legend>
          <Line>{words.mineLead}</Line>
          {data.systems.map((system, position) => {
            const offered = offeredWays(system, firmWays);
            const way = ways[position] ?? "hand";
            const error = errorAt(`way:${system.key}`);
            return (
              <div key={system.key} className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0">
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
          {ways.includes("extension") ? (
            <section className="border-grey-100 flex flex-col gap-2 border-t pt-4">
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
        </fieldset>
      ) : null}
    </>
  );
}
