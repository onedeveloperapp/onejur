// The urgent line of the bell on a person's WhatsApp, from OneJur's number (the user, 2026-12-15): OneJur's name first,
// the line in the bell's own words, and the address to open it where the app has one; a line with no words of its own
// still says there is something new.
import { describe, expect, it } from "vitest";
import { teamText } from "./web.ts";

describe("the urgent line on the team's WhatsApp", () => {
  it("says the bell's line in its own words, with the address to open it", () => {
    const text = teamText(
      { message_key: "atendimento.bell_web_gone", params: {}, link: "/settings/conexoes" },
      "https://app.onejur.com.br",
    );
    expect(text).toBe(
      [
        "Aviso do OneJur",
        "O WhatsApp do escritório foi desconectado do celular. Ligue de novo pelo QR em Conexões",
        "Abra: https://app.onejur.com.br/settings/conexoes",
      ].join("\n\n"),
    );
  });

  it("leaves the address out where the app has none, and falls back when the line has no words", () => {
    expect(
      teamText({ message_key: "atendimento.bell_web_gone", params: {}, link: "/settings/conexoes" }, null),
    ).not.toContain("Abra:");
    expect(teamText({ message_key: "ninguem.nada", params: {}, link: null }, null)).toBe(
      "Aviso do OneJur\n\nHá algo novo para você no OneJur.",
    );
  });
});
