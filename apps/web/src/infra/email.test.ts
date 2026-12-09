// The e-mails' colors are the tokens' light values (rule 13): EMAIL_COLORS keeps them in hex, because not every e-mail
// client reads hsl(), and this test fails when the palette moves without them.
import { EMAIL_COLORS } from "@onejuri/email";
import { common, themes } from "@onejuri/design-tokens";
import { describe, expect, it } from "vitest";

/** "H S% L%" to "#rrggbb", by the CSS formula. */
function hex(triplet: string): string {
  const [h, s, l] = triplet
    .trim()
    .split(/\s+/u)
    .map((part) => Number.parseFloat(part)) as [number, number, number];
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return `#${[0, 8, 4]
    .map((n) =>
      Math.round(channel(n) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

describe("the e-mails' colors", () => {
  it("are the light tokens of the palette in use", () => {
    const tokens: Record<string, string> = { ...common.light, ...themes.blue.light };
    for (const [name, value] of Object.entries(EMAIL_COLORS)) {
      expect(tokens[name], `the token ${name}`).toBeDefined();
      expect(value, name).toBe(hex(tokens[name]!));
    }
  });
});
