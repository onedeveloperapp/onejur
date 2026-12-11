// What the cards of the areas' scripts draw (parity ID-036), from what the identity domain reads: in the setup's step
// and in the settings' page "Roteiros das áreas".
import type { AreaScripts, SetupFacts } from "../../../../domains/identidade/index.ts";
import { shownDay } from "../../../../ui/time.ts";
import type { ScriptsData } from "./setup-scripts.tsx";

export function scriptsData(facts: SetupFacts, scripts: AreaScripts[]): ScriptsData {
  return {
    canEdit: facts.manages,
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
      papers: area.papers,
    })),
  };
}
