// The e-mails' colors are the tokens' light values (rule 13): EMAIL_COLORS keeps them in hex, because not every e-mail
// client reads hsl(), and this test fails when the palette moves without them. The logo at their top is the PNG the
// brand's script derives from the light lockup, at three times the size the frame draws it.
import { readFileSync } from "node:fs";
import path from "node:path";
import { BRAND } from "@onejur/content";
import { EMAIL_COLORS } from "@onejur/email";
import { common, themes } from "@onejur/design-tokens";
import { afterEach, describe, expect, it } from "vitest";
import { EMAIL_LOGO, emailLogo } from "./email.ts";

const PUBLIC = path.resolve(__dirname, "..", "..", "public");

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

describe("the e-mails' logo", () => {
  const saved = process.env.APP_ORIGIN;
  afterEach(() => {
    if (saved === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = saved;
  });

  it("is the light lockup in its own proportion, derived at three times the size it is drawn", () => {
    const master = readFileSync(path.join(PUBLIC, "brand", "lockup-light.svg"), "utf8");
    const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/u.exec(master)!.map(Number) as [number, number, number];
    expect(Math.abs((EMAIL_LOGO.height * width) / height - EMAIL_LOGO.width)).toBeLessThanOrEqual(0.5);
    const png = readFileSync(path.join(PUBLIC, EMAIL_LOGO.path));
    // A PNG's size is in its header: the width at byte 16, the height at byte 20.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([EMAIL_LOGO.width * 3, EMAIL_LOGO.height * 3]);
  });

  it("goes only with the app's address, which a mail program needs whole", () => {
    delete process.env.APP_ORIGIN;
    expect(emailLogo()).toBeNull();
    process.env.APP_ORIGIN = "https://app.exemplo.test/";
    expect(emailLogo()).toEqual({
      src: "https://app.exemplo.test/brand/email-logo.png",
      alt: BRAND.name,
      width: EMAIL_LOGO.width,
      height: EMAIL_LOGO.height,
    });
  });
});
