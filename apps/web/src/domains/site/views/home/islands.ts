// What the home's islands receive (parity SP-016). The islands themselves live beside the home's page
// (`app/(site)/_inicio/`), which hands them to the view: the site's layout imports this domain's door, so an island the
// door reached would be downloaded by every public page. Types only: nothing here enters a bundle.
import type { ComponentType, ReactNode } from "react";

/** A family's hue as the classes an island draws with: the icon's words, its soft disc, a dot. */
export interface HueClasses {
  text: string;
  soft: string;
  dot: string;
}

export interface RadarItem {
  /** Where it came from ("Publicação no DJEN"). */
  source: string;
  icon: ReactNode;
  hue: HueClasses;
  title: string;
  /** The lawsuit and the facts, in one line. */
  detail: string;
  /** What OneJur did with it. */
  action: string;
}

export interface SourceRadarProps {
  /** The region's name for a screen reader. */
  label: string;
  /** "Exemplo fictício". */
  sample: string;
  items: readonly RadarItem[];
  pauseLabel: string;
  playLabel: string;
  /** One per item: "Ver o exemplo 1". */
  gotoLabels: readonly string[];
}

export interface TypingLineProps {
  /** What the field is ("O OneJur agora"). */
  label: string;
  icon: ReactNode;
  phrases: readonly string[];
  /** The name of the hidden list read in its place. */
  listLabel: string;
  pauseLabel: string;
  playLabel: string;
}

export interface StickyCtaProps {
  href: string;
  label: string;
}

/** The four islands of the home: the radar, the typing line, the action fixed on a phone, the reveals' watcher. */
export interface HomeIslands {
  SourceRadar: ComponentType<SourceRadarProps>;
  TypingLine: ComponentType<TypingLineProps>;
  StickyCta: ComponentType<StickyCtaProps>;
  RevealWatcher: ComponentType;
}
