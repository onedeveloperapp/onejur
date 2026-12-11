import { describe, expect, it } from "vitest";
import messages from "./messages.pt-BR.json" with { type: "json" };
import { NUMBER_SETTINGS, settingRange, SETTING_GROUPS, supportNumber } from "./views/settings.ts";

describe("the platform's configuration", () => {
  it("names every number and every group it shows", () => {
    for (const { key } of NUMBER_SETTINGS) expect(messages).toHaveProperty([`config.key.${key}`]);
    for (const group of SETTING_GROUPS) expect(messages).toHaveProperty([`config.group.${group}`]);
  });

  it("keeps each number in its range", () => {
    for (const { min, max } of NUMBER_SETTINGS) expect(min).toBeLessThan(max);
    expect(settingRange("invitation_days")).toMatchObject({ min: 1, max: 60 });
    expect(settingRange("ai_prices")).toBeNull();
  });

  it("reads a support number as it is typed", () => {
    expect(supportNumber("(62) 99876-5432")).toBe("5562998765432");
    expect(supportNumber("+55 62 3876-5432")).toBe("556238765432");
    expect(supportNumber(" ")).toBe("");
    expect(supportNumber("12345")).toBeNull();
  });
});
