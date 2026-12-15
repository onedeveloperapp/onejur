// The journeys' own `test` (docs/PLANO.md 4.8): each test gets the invented people and firms of its run, deleted at
// its end whatever happened, and opens its browser contexts through `abrir`, which gives the project's device, a phone
// or a computer, carries Vercel's bypass to the app alone (never to Supabase, which a sign-in reaches from the
// browser), collects the pages' errors and, when the test failed, photographs each page that shows no secret.
import {
  test as base,
  devices,
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type TestInfo,
} from "@playwright/test";
import { BASE_URL, BYPASS_HEADERS, ORIGIN, SECRET_PAGES } from "./ambiente.ts";
import { Inventados } from "./inventados.ts";

/** The phone of the journeys: a mid-range Android's screen, in Chromium. */
export const PHONE = devices["Pixel 7"];
export const DESKTOP = devices["Desktop Chrome"];

/** Whose device a context takes: the project's (computador or celular), or always a phone, or always a computer. */
export type Profile = "projeto" | "celular" | "computador";

interface Fixtures {
  inventados: Inventados;
  abrir: (profile?: Profile, extra?: BrowserContextOptions) => Promise<BrowserContext>;
}

async function photograph(contexts: BrowserContext[], testInfo: TestInfo): Promise<void> {
  for (const [c, context] of contexts.entries()) {
    for (const [p, page] of context.pages().entries()) {
      const at = (() => {
        try {
          return new URL(page.url()).pathname;
        } catch {
          return "/";
        }
      })();
      if (SECRET_PAGES.test(at) || page.isClosed()) continue;
      const file = testInfo.outputPath(`pagina-${c}-${p}.png`);
      const shot = await page.screenshot({ path: file, fullPage: true }).catch(() => null);
      if (shot) await testInfo.attach(`pagina-${c}-${p}`, { path: file, contentType: "image/png" });
    }
  }
}

export const test = base.extend<Fixtures>({
  inventados: async ({ browserName: _ }, use) => {
    const made = new Inventados();
    await made.ready();
    // What follows use() is the fixture's teardown, which Playwright runs whatever came of the test.
    await use(made);
    const left = await made.cleanup();
    if (left.people || left.firms) throw new Error(`Invented data left behind: ${JSON.stringify(left)}`);
  },

  abrir: async ({ browser, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor }, use, testInfo) => {
    const opened: BrowserContext[] = [];
    const errors: string[] = [];
    await use(async (profile = "projeto", extra = {}) => {
      const device =
        profile === "celular"
          ? PHONE
          : profile === "computador"
            ? DESKTOP
            : { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor };
      const context = await browser.newContext({
        ...device,
        baseURL: BASE_URL,
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
        ...extra,
      });
      if (Object.keys(BYPASS_HEADERS).length) {
        await context.route(
          (url) => url.origin === ORIGIN,
          (route) => route.continue({ headers: { ...route.request().headers(), ...BYPASS_HEADERS } }),
        );
      }
      context.on("page", (page) =>
        page.on("pageerror", (error) =>
          errors.push(`${new URL(page.url()).pathname}: ${error.name}: ${error.message.slice(0, 160)}`),
        ),
      );
      opened.push(context);
      return context;
    });
    const failed = testInfo.status !== testInfo.expectedStatus;
    if (failed) await photograph(opened, testInfo);
    for (const context of opened) await context.close().catch(() => null);
    if (!failed && errors.length) throw new Error(`Errors in the pages: ${errors.join("; ")}`);
  },
});

/**
 * Clicks an island's control once React has hydrated it: a click on the server's markup before that is lost, or
 * replayed by React later, and a journey would then wait for what never came or see it come late.
 */
export async function press(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  await locator.evaluate(
    (element) =>
      new Promise<void>((resolve, reject) => {
        const deadline = Date.now() + 20_000;
        const check = () => {
          if (Object.keys(element).some((key) => key.startsWith("__reactProps"))) return resolve();
          if (Date.now() > deadline) return reject(new Error("never hydrated"));
          setTimeout(check, 50);
        };
        check();
      }),
  );
  await locator.click();
}

export { expect };
