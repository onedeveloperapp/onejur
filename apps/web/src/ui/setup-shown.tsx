"use client";

// Whether a setup is on screen (the product rule "never divert attention from a setup": the frame counts too). The
// setup's own route (/configurar) says it by its address; any page that draws a SetupWizard says it by the mark the
// wizard keeps while it is mounted, with the step it shows. The frame then leaves out its search and its "Adicionar"
// wherever a setup is drawn, and on the setup's own route also its menu, its bell, the plan and the way to the profile,
// naming the step in their place; the setup's end, on another page, gives the whole frame back. A rule by address
// alone would miss a setup drawn on a page that is not its own.
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

export interface SetupStepShown {
  current: number;
  total: number;
  label: string;
}

const SETUP_ROUTE = /^\/configurar(?:\/|$)/u;

const marks = new Map<symbol, SetupStepShown>();
const listeners = new Set<() => void>();
let snapshot: SetupStepShown | null = null;

function publish() {
  snapshot = [...marks.values()].at(-1) ?? null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Kept by a setup while it is on screen, with the step it shows. */
export function useMarkSetupShown(step: SetupStepShown): void {
  const { current, total, label } = step;
  useEffect(() => {
    const id = Symbol("setup");
    marks.set(id, { current, total, label });
    publish();
    return () => {
      marks.delete(id);
      publish();
    };
  }, [current, total, label]);
}

/** Whether a setup is on screen, whether this is the setup's own route, and the step a setup shows. */
export function useSetupShown(): { shown: boolean; onRoute: boolean; step: SetupStepShown | null } {
  const path = usePathname() ?? "";
  const step = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );
  const onRoute = SETUP_ROUTE.test(path);
  return { shown: onRoute || step !== null, onRoute, step };
}

/**
 * What the frame leaves out while a setup is on screen: on the setup's own route (`route`, the default: the menu's
 * links, the bell, the profile) or wherever one is drawn (`shown`: the search, "Adicionar").
 */
export function OutsideSetup({ when = "route", children }: { when?: "route" | "shown"; children: ReactNode }) {
  const { shown, onRoute } = useSetupShown();
  return (when === "route" ? onRoute : shown) ? null : children;
}
