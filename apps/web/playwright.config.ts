// The journeys and the timed walk (docs/PLANO.md 4.8: Jornadas, Tempo na tela; parity PL-038), against a running app:
// E2E_BASE_URL (a local `next start` on 3201 by default, the staging after F9) and the database it uses
// (E2E_DATABASE_URL, or DATABASE_URL of apps/web/.env.local, read by name). Nothing here starts a server.
//   npm run test:e2e     the base checks and the five journeys, on a computer and on a phone
//   npm run test:tempo   the timed walk: the first and the largest contentful paint, desktop and a slow phone
// No trace, video or automatic screenshot: they would keep a password typed or the second factor's key. A failed test
// photographs only the pages that show no secret (e2e/apoio/teste.ts), and the page snapshot Playwright writes beside a
// failure is turned off for the same reason.
import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, BYPASS_HEADERS } from "./e2e/apoio/ambiente.ts";

process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // A journey waits for the worker on the server (a turn of the conversation, a piece issued, a publication read).
  timeout: 10 * 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  workers: Number(process.env.E2E_WORKERS ?? 2),
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    extraHTTPHeaders: BYPASS_HEADERS,
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"] }, testIgnore: /tempo-na-tela/u },
    { name: "celular", use: { ...devices["Pixel 7"] }, testIgnore: /tempo-na-tela/u },
    { name: "tempo", use: { ...devices["Desktop Chrome"] }, testMatch: /tempo-na-tela\.spec\.ts$/u },
  ],
});
