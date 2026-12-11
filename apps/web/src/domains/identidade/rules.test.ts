import { describe, expect, it } from "vitest";
import { deviceOf, gateFor, maskEmail, nameOk, passwordMissing, safeNext, teamActions } from "./rules.ts";

describe("the door's rules", () => {
  it("asks a name of three letters", () => {
    expect(nameOk("Al")).toBe(false);
    expect(nameOk("  Ana  ")).toBe(true);
  });

  it("says what a password lacks", () => {
    expect(passwordMissing("curta")).toEqual(["length", "upper", "symbol"]);
    expect(passwordMissing("SemSimbolo1")).toEqual(["symbol"]);
    expect(passwordMissing("Senha-Forte")).toEqual([]);
    expect(passwordMissing("ÁÉÍóúç#xyz")).toEqual([]);
  });

  it("masks an invited address, keeping its first letter and its domain", () => {
    expect(maskEmail("fundadora@exemplo.test")).toBe("f••••••••@exemplo.test");
    expect(maskEmail("a@exemplo.test")).toBe("a•••@exemplo.test");
    expect(maskEmail("sem-arroba")).toBe("•••");
  });

  it("sends only to a path of this app after signing in", () => {
    expect(safeNext("/casos/1")).toBe("/casos/1");
    expect(safeNext("https://outro.site")).toBe("/inicio");
    expect(safeNext("//outro.site")).toBe("/inicio");
    expect(safeNext("/\\outro.site")).toBe("/inicio");
    expect(safeNext(null, "/comecar")).toBe("/comecar");
  });

  it("sends each viewer where the gate says", () => {
    expect(gateFor({ code: "ok", operator: false }, "/inicio")).toBeNull();
    expect(gateFor({ code: "session_ended", operator: null }, "/inicio")).toBe("/entrar");
    expect(gateFor({ code: "factor_due", operator: null }, "/casos/1")).toBe("/entrar/fator?next=%2Fcasos%2F1");
    expect(gateFor({ code: "factor_missing", operator: null }, "/inicio")).toBe("/fator");
    expect(gateFor({ code: "no_firm", operator: false }, "/inicio")).toBe("/comecar");
    expect(gateFor({ code: "no_firm", operator: true }, "/inicio")).toBe("/admin");
  });

  it("asks for a legal text in force before anything else", () => {
    expect(gateFor({ code: "ok", operator: false, setup: "firm", terms_due: true }, "/equipe")).toBe(
      "/aceite?next=%2Fequipe",
    );
    expect(gateFor({ code: "no_firm", operator: false, terms_due: true }, "/comecar")).toBe("/aceite?next=%2Fcomecar");
    expect(gateFor({ code: "ok", operator: false, terms_due: false }, "/equipe")).toBeNull();
  });

  it("opens a setup never answered in place of the home, and only of the home", () => {
    expect(gateFor({ code: "ok", operator: false, setup: "firm" }, "/inicio")).toBe("/configurar");
    expect(gateFor({ code: "ok", operator: false, setup: "person" }, "/inicio?x=1")).toBe("/configurar");
    expect(gateFor({ code: "ok", operator: false, setup: "firm" }, "/equipe")).toBeNull();
    expect(gateFor({ code: "ok", operator: false, setup: null }, "/inicio")).toBeNull();
  });
});

describe("what a row of the team offers", () => {
  const owner = { role: "owner" as const, is_me: false };
  const admin = { role: "admin" as const, is_me: false };
  const member = { role: "member" as const, is_me: false };

  it("gives the titular every act over others and none that would leave the firm without one", () => {
    expect(teamActions("owner", member)).toEqual({
      function: true,
      role: true,
      remove: true,
      transfer: true,
      leave: false,
    });
    expect(teamActions("owner", admin)).toEqual({
      function: true,
      role: true,
      remove: true,
      transfer: true,
      leave: false,
    });
    expect(teamActions("owner", { role: "owner", is_me: true })).toEqual({
      function: true,
      role: false,
      remove: false,
      transfer: false,
      leave: false,
    });
  });

  it("lets an admin change plain members and their own function, never the titular or another admin", () => {
    expect(teamActions("admin", member)).toMatchObject({ function: true, role: false, remove: true, transfer: false });
    expect(teamActions("admin", admin)).toMatchObject({ function: false, remove: false });
    expect(teamActions("admin", owner)).toMatchObject({ function: false, remove: false });
    expect(teamActions("admin", { role: "admin", is_me: true })).toMatchObject({
      function: true,
      remove: false,
      leave: true,
    });
  });

  it("gives a member only the way out", () => {
    expect(teamActions("member", admin)).toEqual({
      function: false,
      role: false,
      remove: false,
      transfer: false,
      leave: false,
    });
    expect(teamActions("member", { role: "member", is_me: true })).toEqual({
      function: false,
      role: false,
      remove: false,
      transfer: false,
      leave: true,
    });
  });
});

describe("deviceOf", () => {
  const agents: [string, ReturnType<typeof deviceOf>][] = [
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      { browser: "chrome", system: "windows" },
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      { browser: "edge", system: "windows" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      { browser: "safari", system: "iphone" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
      { browser: "chrome", system: "iphone" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
      { browser: "samsung", system: "android" },
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      { browser: "safari", system: "macos" },
    ],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", { browser: "firefox", system: "linux" }],
    [
      "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/115.0.0.0",
      { browser: "opera", system: "chromeos" },
    ],
  ];

  it("reads the browser and the system of the common agents, the look-alikes first", () => {
    for (const [agent, device] of agents) expect(deviceOf(agent)).toEqual(device);
  });

  it("says nothing it does not know", () => {
    expect(deviceOf(null)).toEqual({ browser: null, system: null });
    expect(deviceOf("")).toEqual({ browser: null, system: null });
    expect(deviceOf("node-fetch/1.0")).toEqual({ browser: null, system: null });
  });
});
