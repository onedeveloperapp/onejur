---
name: marketing-verify
description: Visual verification of marketing pages against the premium bar — runs the app, captures screenshots at 3 widths × light/dark, and judges the actual pixels (evidence above the fold, archetypes, background changes, density, fired reveals). Use AFTER building or substantially editing any page of the public site (the project's rule names its folders), before declaring it done; also when asked to "verify/check the marketing page" or audit it against docs/DESIGN.md.
---

# Marketing visual verification

The premium bar (`docs/DESIGN.md` + the `marketing-page` skill) is judged on PIXELS, not on code review. This skill makes the check executable: render the page, look at it, verdict each bar item. A page is not "done" because it typechecks — it is done when the screenshots pass.

## 1. Run the app

- Prefer a production build served locally (`next build` then `next start`, on a port the project's notes leave free): the public site is static, and a production server is what visitors get, budgets included. A dev server is acceptable for a quick look. Start it in the background, wait until it answers, and reuse one already running. Set `BASE_URL` to its address.

## 2. Capture

Screenshots go to the session scratchpad (never into the repo). One-time setup in the scratchpad: `npm init -y && npm i playwright && npx playwright install chromium` (~130MB, cached machine-wide). If the browser download is impossible (offline/CI), skip to the degraded mode below.

Write an ad-hoc script from this template (adjust `routes`):

```js
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const routes = ["/"]; // every route you touched
const viewports = [
  [375, 812],
  [768, 1024],
  [1440, 900],
];
const browser = await chromium.launch();
for (const route of routes) {
  for (const [width, height] of viewports) {
    for (const dark of [false, true]) {
      const page = await browser.newPage({ viewport: { width, height } });
      // Emulating the OS color scheme renders dark the way a visitor's
      // system does; injecting a class into <html> may be undone on hydration.
      if (dark) await page.emulateMedia({ colorScheme: "dark" });
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      // Scroll the full page in steps so every reveal fires, then return to top.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(800);
      const slug = route.replaceAll("/", "_") || "home";
      await page.screenshot({ path: `shots/${slug}-${width}${dark ? "-dark" : ""}.png`, fullPage: true });
      if (width === 1440 && !dark) await page.screenshot({ path: `shots/${slug}-fold.png` }); // above-the-fold
      await page.close();
    }
  }
}
await browser.close();
```

Extra passes when relevant: `page.emulateMedia({ reducedMotion: "reduce" })` (everything must render static AND visible), and JavaScript off (`browser.newContext({ javaScriptEnabled: false })`): a static page must read whole without a script, its menu and its forms included where they can.

## 2b. MEASURE before you judge (a class can be silently dropped)

Eyeballing a full-page thumbnail hides the most damaging failure: a token class that **never reached the DOM**. Real case: a class-merging helper (tailwind-merge) did not know the custom `text-display-*` scale, classified it as a text COLOR, saw it conflict with `text-primary`, and dropped the size — so "oversized" stat numbers rendered at base size and the whole page read flat while every checklist item still "passed".

So assert the computed values, don't trust the classes:

```js
const sizes = await page.evaluate(() =>
  [...document.querySelectorAll('[class*="text-display-"]')].map((el) => ({
    cls: [...el.classList].find((c) => c.startsWith("text-display-")),
    px: parseFloat(getComputedStyle(el).fontSize),
    font: getComputedStyle(el).fontFamily.split(",")[0],
  })),
);
```

- Every `text-display-*` element must be **well above body size** (at 1440: `display-2xl` ≈ 84px, `display-xl` ≈ 64px, `display-lg` ≈ 45px). Anything landing near 16px means the class was dropped — fix the merge config, not the markup.
- `font` must be the committed display face, not the body face.
- Count the elements you expect: if the selector finds fewer than the page's headings + stat numbers, a class was stripped somewhere.

Also assert the layered-composition and breakout invariants:

```js
const layout = await page.evaluate(() => ({
  satellites: document.querySelectorAll("[data-composition-satellite]").length,
  overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
}));
```

- At 1440, `satellites` ≥ 2 when the library marks its satellites with `data-composition-satellite` (the hero is a layered composition, not a flat frame — premium bar #9). Zero means the composition collapsed or was never used; a library that does not mark them is judged on the fold shot.
- At **375**, `overflow` must be `true` (`scrollWidth <= clientWidth`). Breakouts and full-bleed sections are the horizontal-overflow risk — this is the deterministic check for it.
- At a width below the breakpoint where satellites overlap the frame, they may sit in a chip row under it: that is the mobile layout, not a bug.

And measure the weight the visitor pays, per page, against the site's budgets (the project's rule gives them): the JavaScript, HTML and CSS transferred, read from `page.on("response")` or the build's own report. A page over budget FAILS like a visual defect.

## 3. Judge (Read every screenshot — actually look)

Verdict each item PASS/FAIL with the screenshot as evidence:

1. **Evidence above the fold** — the `-fold.png` shows product media (a framed composition or a screenshot), not text+buttons only.
2. **≥2 archetypes beyond the centered stack** — visible in the full-page shot (split hero, zig-zag rows, bento, stat band...).
3. **Background changes ≥2×** along the full-page shot — no flat single-color void.
4. **Density at 1440** — no viewport-height stretch of the full-page shot >50% empty.
5. **Reveals all fired** — after the scripted scroll, no invisible/blank section anywhere in the full-page shot.
6. **Display typography** — headings are clearly the committed display font, not the body font.
7. **Harmonic palette** — at least two hues beyond primary, consistently mapped; dark shots stay legible (borders, muted text).
8. **Mobile (375)** — no horizontal scroll, no overlapping/clipped text, media scales.

9. **Nothing is a stock component with new text.** The failure this skill exists to catch: the page passes every item above and still looks like the template, because the mid/lower sections reused generic components while only the hero got real craft. Ask of every section: is the visual here _specific to this product_, or would it appear unchanged on any SaaS page? A section whose only visual is a small lonely icon in a tall empty card FAILS — give it real evidence (a domain visual, an oversized number) or merge it away.
10. **Layered hero** — the fold shot shows floating satellite chips overlapping the frame (a composition), not a single flat rectangle. Confirmed numerically by the `satellites ≥ 2` measurement above.
11. **Breakout present** — the full-page shot has one angled band or edge-bleeding media; the page is not a stack of centered containers.
12. **Real imagery when available** — if the site's image folder has real captures, the page uses them (not a placeholder). When it has none, the token-drawn composition is correct — do not fail this.
13. **Ambient motion + reduced-motion pass** — in the normal capture something breathes (a floated chip offset between two shots, stat numbers mid-count); in the `reducedMotion: "reduce"` pass EVERYTHING is static AND fully visible (no chip stuck invisible, no un-drawn chart).
14. **Blueprint comparison (only when `docs/DESIGN.md` has a `## Reference blueprint` section).** `Read` the reference screenshots (still in `attachments/` — blueprint mode keeps them until this passes) AND the page's full-page shot, and walk the blueprint table row by row: same section order, same composition per section (media side, layering, breakout placement), every `Deviation:` note accounted for. Judge STRUCTURE, not identity — colors/type/copy are supposed to differ (they are the project's own). A missing/reordered/approximated section FAILS with the row number named. When all rows pass, tell the user the blueprint is satisfied and the reference files in `attachments/` can now be deleted.

## 4. Close the loop

- Report the verdict table to the user (one line per item, with the failing screenshot named).
- FAIL items: fix under the `marketing-page` skill rules (STRICT direction — fix the page, don't restyle the system), then re-capture and re-judge. Do not report "done" with open FAILs.
- Clean up: screenshots stay in the scratchpad; nothing from this skill is committed; stop only the server you started.

## Degraded mode (no browser available)

Say so explicitly, then do the best static pass: the build must succeed; re-read the page against the premium bar checklist in code; list the items that could NOT be visually verified and ask the user to eyeball the page once. Never silently claim visual verification that didn't happen.
