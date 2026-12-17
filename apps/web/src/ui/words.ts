// The kit's own words (docs/PLANO.md 4.6), from its catalog: a server component says them with say(); an island gets
// from the server the text it shows, with the product's name in place and its own values ({time}, {count}) left for
// it to fill, so no island carries a catalog.
import { withBrand } from "@onejur/content";
import { fill } from "../infra/catalog.ts";
import messages from "./messages.pt-BR.json" with { type: "json" };
import type { KitWords } from "./unsaved.tsx";

export type UiKey = keyof typeof messages;

export function say(key: UiKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** A text for an island: the brand in place, its other {names} kept for the island. */
export function template(key: UiKey): string {
  return withBrand(messages[key]);
}

/** The kit's own words its islands say (ui/unsaved.tsx), given once by the root layout of the logged area. */
export function kitWords(): KitWords {
  return {
    unsaved: { said: say("drawer.unsaved"), keep: say("drawer.keep"), leave: say("drawer.leave") },
    understood: say("outcome.understood"),
    stopWaiting: say("reading.stop"),
  };
}

/** "há 20 minutos", "há 1 hora", "agora": how long ago, in whole units. */
export function ago(at: Date | string | number, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(at).getTime()) / 60_000);
  if (minutes < 1) return say("ago.now");
  if (minutes < 60) return minutes === 1 ? say("ago.minute") : say("ago.minutes", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? say("ago.hour") : say("ago.hours", { count: hours });
  const days = Math.floor(hours / 24);
  return days === 1 ? say("ago.day") : say("ago.days", { count: days });
}
