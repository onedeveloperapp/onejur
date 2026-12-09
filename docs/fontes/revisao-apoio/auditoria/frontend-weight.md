# What ships to the browser (frontend-weight)

Read-only review of `apps/web` on disk, 2026-12-08. No build was run: no production bundle exists on the machine (`apps/web/.next` is a dev build), so every byte figure below is either **measured on sources** (file sizes, gzip of sources, import graphs walked with a script) or an **estimate** from library sizes, and is labelled.

## 1. Summary

The logged area is a client-rendered application wearing a server-rendered coat. Pages are server loaders that hand everything to one client view; the shell then refuses to draw the page until React has mounted, under a white overlay. Around that sit four avoidable weights that every page pays, public site and passenger link included: the whole message catalog inlined in every HTML document (about 1 MB, 250 KB gzip), an icon registry that puts all 431 icons in the shell (about 1.3 MB, 250 KB gzip), a runtime CSS-in-JS engine that is used for nothing the code writes itself (3 `sx`, 0 `styled`, against 7,243 `className`), and one 600 KB stylesheet of template overrides. None of this depends on the tiny database host: it would cost the same on any host, and it is paid by the user's phone and by Vercel's function time, not by Postgres.

What is good and should stay: the design tokens as the only source of colour and shape, Tailwind as the one vocabulary the code actually writes, the marketing layer (18 client files, 2,257 lines, CSS-first motion, GSAP loaded on demand), the per-icon import rule, the module registry loading module code through `next/dynamic`, PDF writers imported on demand, fonts through `next/font` with one face not preloaded, and no tracker in the logged area.

## 2. What exists (measured)

| Fact | Value | How |
|---|---|---|
| Client files (`"use client"`) | 517 files, 146,107 lines | script over `src` |
| Share of the logged area that is client | 288 of 407 `.tsx` under `app/(dashboard)`; 106,149 of 118,110 lines (90%) | grep |
| Server components under `(dashboard)` that are not a page, layout or loading file | 1 (`settings/components/settings-menu.tsx`) | grep |
| `page.tsx` that are themselves client | 18 of 107 (9 auth, 7 admin, 2 settings) | grep |
| `next/dynamic` uses | 4 (3 for module sections, 1 panel) | grep |
| Routes with static rendering | 1 (`one.webmanifest`); `sitemap.ts` revalidates hourly | grep of route config |
| `sx={` / `styled(` / `className=` | 3 / 0 / 7,243 (535 files) | grep |
| `<Box` / `<Typography` / `<Grid` | 2,733 / 1,971 / 551, none with `sx` | grep |
| Override CSS | 48 files, 7,403 lines, 185 KB source, 1,480 `@apply` lines | `wc`, grep |
| Compiled global stylesheet (dev build of 2026-12-08) | 607 KB; 5,440 `.Mui*` selector uses (568 distinct); about 48 KB gzip once whitespace is collapsed | `.next/static/chunks/apps_web_src_style_global_css_*.css` |
| Message catalog | 1,077,962 bytes; 996 KB minified; 250 KB gzip, 230 KB brotli | `packages/content/messages/pt-BR.json` |
| `product` namespace | 13,045 flat keys, 941 KB (94% of the catalog) | node |
| Icon files | 884: 431 Nexture SVG components (1.63 MB), 431 Phosphor-alias files (330 adapters over 310 glyphs, 101 stubs that re-export Nexture), 17 illustrations | `ls`, grep |
| Icons named as data | about 42 distinct names in code (37 in `menu-items.ts`), plus what the operator types in the module catalog | grep |
| Icons imported one by one | 158 distinct, from 321 files | grep |

## 3. Question 1: what a first load downloads and hydrates

### 3.1 Every HTML document carries the whole catalog

`app/layout.tsx:112` reads `getMessages()` and `:152` passes all of it to `NextIntlClientProvider`, a client component, so the catalog is serialised into the Flight payload inlined in the HTML of **every** document: public home, blog post, sign-in, the passenger's link `/c/[token]`, every dashboard page. `app/[locale]/layout.tsx:30-33` passes it a second time for public pages (whether React dedupes the second copy was not verified). Measured: 996 KB minified, 250 KB gzip. The public site uses the `marketing` namespace, 23 KB of it. The passenger page references 345 keys.

It cannot be subset as built: `product` is one flat namespace of 13,045 keys, and 560 of 597 `useTranslations` calls ask for `"product"`. The cause is the rendering model (section 4): 368 client files call `useTranslations`, so the strings must be in the browser. A server-rendered view needs none of them there.

### 3.2 The logged shell (every dashboard page)

Import graph walked from `app/layout.tsx` + `app/(dashboard)/layout.tsx` through every static, non-type import, stopping at `"use server"` files. First-party code reachable from the shell: **679 files, 35,270 lines, 1,448 KB of source**.

| Part | Size | Kind |
|---|---|---|
| Icon registry: 310 Phosphor glyph definitions (`dist/defs`, six weights each) | 979 KB raw, 180 KB gzip | measured on the package files |
| Icon registry: 101 Nexture fallbacks | 360 KB source, 68 KB gzip | measured on sources |
| Shell's own code, icons apart: 144 files, 23,365 lines (53 components, 87 lib modules) | 589 KB with comments stripped, 150 KB gzip: an upper bound, tree-shaking of lib modules lowers it | measured on sources |
| React, React DOM, Next runtime | about 100 KB gzip | estimate (Next 15 baseline) |
| MUI Material + system + Emotion, for what the shell draws | about 90 to 120 KB gzip | estimate |
| supabase-js (bell, user menu, live reads) | about 40 KB gzip | estimate |
| next-intl client with the ICU formatter | about 15 to 20 KB gzip | estimate |
| notistack, tailwind-merge, imask, react-number-format, fflate, tw-screens | about 40 to 50 KB gzip | estimate |
| **Shell JavaScript** | **about 650 to 750 KB gzip, 2.5 to 3 MB to parse** | estimate |
| HTML: catalog | 250 KB gzip | measured |
| CSS | about 48 KB gzip | measured on the dev build |

Why the shell is that large:
- `components/layout/menu/primary-item.tsx:8`, `secondary-item.tsx:10` and `components/product/module-icon.tsx:3` import `icons/icon-registry.tsx`, whose `IconMap` object names all 431 icons, so none can be shaken out. The project knows it (`src/icons/README.md`, `apps/web/CLAUDE.md`: "ships the whole set and is for the menu only"). The menu needs about 40.
- `components/layout/add/add-menu.tsx:9-13` statically imports `AddPanel`, `FinanceAddPanel` and `NewPersonPanel`, which pull `deadline-panel.tsx`, `hearing-panel.tsx`, `financeiro/contas/bill-panels.tsx` (30 KB), `lib/cases/cases.ts` (45 KB), `packages/rules/src/deadlines.ts` (34 KB), `lib/test-chat/test-chat.ts` and the masked fields. All of it downloads on every page for panels opened by a click.
- `components/layout/pending/pending-center.tsx` imports `lib/firm/pending.ts` (35 KB) and through it `lib/firm/today.ts` and `lib/publications/publications.ts` (33 KB).
- `hooks/use-screen.ts:1` imports `tailwind.config.ts` (with `tailwindcss/plugin`) into the root client bundle to read six breakpoint numbers.

### 3.3 The page is not in the HTML, and a white overlay covers the wait

`components/layout/containers/content-wrapper.tsx:19-21` returns `null` until a `useEffect` has run. The page's children are therefore never rendered on the server: the HTML of a dashboard page holds a header stub, the menu and no content (the header does the same, `header.tsx:70`). The server still runs the page and its 25 reads and ships the result as Flight props. On top, `app/layout.tsx:130-141` draws `#initial-loader`, a fixed full-screen white layer (`public/initial-loader.css`; its spinner is commented out) that `public/initial-loader.js` removes 300 ms after `document.readyState === "complete"`, or after 5 s.

So on a first load the person sees white until every script, font and image has arrived, then React hydrates the shell, mounts, and only then renders the page in the browser. The 50 `loading.tsx` skeletons and the shell's `Suspense` cannot appear in the HTML either. Server rendering is paid for in full (function time, database reads, payload) and its one benefit, content in the first bytes, is thrown away. This is a design defect, independent of the host.

### 3.4 What the public site pays for the shared root

The marketing layer itself is lean: 45 files, 61 KB stripped (15 KB gzip) for its shell, 30 KB more for the home. But the root layout wraps it in `AppRouterCacheProvider` (Emotion), `ThemeProvider` (`createTheme`, `react-use`), `NextIntlClientProvider` with the full catalog, `LayoutContextProvider` (the dashboard menu's state machine and resize listeners), `BackgroundWrapper` and notistack's `SnackbarProvider` (`app/layout.tsx:144-162`). 18 marketing files import MUI, mostly for `Button` (15 files), so Button, Drawer, Accordion, Alert and Input hydrate through Emotion.

Estimate for a public page: about 220 to 260 KB gzip of JavaScript (100 framework, 70 to 90 MUI and Emotion, 15 to 20 next-intl client, 10 notistack, 15 to 25 own), plus 250 KB gzip of catalog in the HTML, plus the 48 KB stylesheet carrying the overrides of every dashboard component. Of that, the page needs the framework and about 15 KB.

Also: `app/layout.tsx:117` calls `headers()` for every request, so **no page of the site can be static**; each public view is a function invocation and three database reads in the marketing layout (`getSupportChannels`, `getLaunchStage`, `getLegalEntity`). Reasoned from the code, not verified in a build output.

The passenger's link `/c/[token]` (a phone on mobile data) has the same root plus 99 files of its own: 16,464 lines, 437 KB stripped, up to 110 KB gzip, including `packages/knowledge/src/citations.ts` (59 KB), `lib/cases/cases.ts` and `lib/whatsapp/conversations.ts`, reached through shared modules that mix a few constants with heavy logic.

## 4. Question 2: the server and client split

It is exactly "a server loader that hands everything to one large client view". Of 407 component files in the logged area, the server ones are 75 pages, the loading files, 2 layouts and one menu. 64 files are named `*-view.tsx`; all are client.

`app/(dashboard)/inicio/home-view.tsx` is the clearest case: 1,046 lines, `"use client"`, **0 `useState`, 0 `useEffect`, 4 handlers**. It is client so that `useLiveRead` can call `router.refresh()` (`:249-257`) and three buttons can do the same (`:335`, `:405`, `:419`), and `router.refresh()` re-renders the page on the server anyway. The home also imports `configurar/setup-view.tsx` and `person-setup-view.tsx` statically (`inicio/page.tsx:2,4`), so a daily visit downloads the one-time setup wizard: the home's own closure is 102 files, 26,571 lines, 679 KB stripped (up to 171 KB gzip) beyond the shell.

How much could render on the server. Measured interaction density (state hooks plus `on*=` handlers per 100 lines) over the 517 client files:

| Density | Files | Lines |
|---|---|---|
| 0 | 92 | 9,165 |
| under 1 | 27 | 7,148 |
| 1 to 3 | 157 | 44,900 |
| over 3 | 241 | 84,894 |

Estimate: the first two rows whole, about 70% of the third and 20% of the fourth: **about 60 to 65 thousand of the 146 thousand lines (roughly 40%)** are presentation that needs no JavaScript in the browser. The rest is real interaction (forms, panels, the composer, the draft editor) and stays client.

Three costs follow from the pattern: (a) every string and icon of a read-only screen ships and hydrates; (b) each page's data travels as Flight props, and again on each of the 156 `router.refresh()` call sites; (c) a card cannot stream on its own: one slow read holds the whole view (host-facts: the home vanishes when `firm_today` fails).

The case screen (`casos/[id]`) is the heaviest: `case-view.tsx` has 76 imports and mounts every tab's panel, hidden (`case-view.tsx:566`, by design, so nothing typed is lost). Its own closure is 185 files, 51,347 lines, 1,351 KB stripped, up to 328 KB gzip, plus `@mui/x-charts` and `@mui/lab`.

## 5. Question 3: two styling systems and the override CSS

What each does in practice:
- **Tailwind 4 + tokens**: all layout, colour and type the project writes. 7,243 `className` uses.
- **Emotion (runtime CSS-in-JS)**: only MUI's own default styles. The code writes 3 `sx` props and no `styled`.
- **`src/style/**` (7,403 lines)**: Tailwind `@apply` rules against `.Mui*` classes, in a later CSS layer, to repaint MUI's defaults in the token palette.

So the browser runs Emotion to inject defaults that a 600 KB stylesheet then overrides. Runtime cost: Emotion serialises and hashes styles for each styled element on render and hydration, and `<Box>` (2,733) and `<Typography>` (1,971) are the two most used "components", each a plain `div` or `p` with classes passed through the styling engine. Not measured; on a mid-range phone this is typically a visible part of hydration time. `theme/mui-layer-override.tsx` also inserts a `<style>` into `<head>` after mount to force the layer order, which restyles the document once more.

Maintenance cost, in the repository's own words: `scripts/check-mui-classes.mjs:3-4` exists because of "a defect class this repo hit three times: a stylesheet rule written against a MUI class that the DOM never receives"; `style/inputs/button.css:8-18` records that the app failed keyboard focus on every button because MUI, the theme and the template cancelled each other, and that 84 of 140 `:focus` rules targeted classes MUI 9 does not emit.

Much of the override CSS is template residue. `button.css` is 1,859 lines covering every colour of the template, while `<Button color=…>` uses four (grey 403, inherit 119, primary 16, error 13). Overrides exist for components the app never renders (JSX uses counted): Rating 0, Fab 0, BottomNavigation 0, ImageList 0, Pagination 0, Stepper 0, TreeView 0, the date pickers (dead, below), Slider (1), plus `plugins/video-player-vidstack.css` and `file-upload-react-dropzone.css` for packages nobody imports: about 1,190 lines.

One would do: Tailwind with tokens, over headless accessible primitives. MUI is being used as a behaviour library whose look is fully replaced.

## 6. Question 4: dead or nearly dead dependencies (each confirmed by search over ts, tsx, mjs, css and config)

| Dependency | Finding | Verdict |
|---|---|---|
| `@vidstack/react` | 0 imports; only an 81-line CSS file | remove both |
| `react-dropzone` | 0 imports; a 5-line CSS file | remove both |
| `zod` | 0 imports in `apps/web` and in `packages` | remove |
| `@mui/x-tree-view` | one type alias (`theme/mui-extend.ts:323`) and 67 lines of CSS | remove |
| `@mui/x-date-pickers`, `dayjs` | imported only by 4 files in `components/data-grid` that nothing imports, and by `components/product/picker-locale.ts`, which nothing imports; 369 lines of CSS. Dates use native inputs (37 files) | remove |
| `components/data-grid/*` | 9 of 11 files have no importer (only `data-table.tsx` and `data-grid-pagination.tsx` live) | delete 9 |
| `components/charts/*`, `hooks/use-chart-palette.ts`, `hooks/use-chart-tooltip-data.ts` | no live importer | delete |
| `@mui/x-charts` | one live component, `SparkLineChart` (`components/product/trend-sparkline.tsx`), on two screens; the project already draws its funnel, gauge and bars itself | replace with a server-rendered SVG |
| `@mui/lab` (beta) | one file, `chronology-timeline.tsx` | replace with list markup |
| `react-use` | one hook, `useLocalStorage`, in the root provider | 15 lines of own code |
| `tw-screens` | one file; drags `tailwind.config.ts` into the root bundle | a `matchMedia` hook |
| `gsap` | one on-demand import (`marketing/parallax.tsx:46`) for chips on the home | keep lazy, or CSS scroll timeline |
| `formik`, `yup` | 9 files (auth, two site forms, three panels) beside 127 server-action files that use plain forms | one form approach |
| `@mui/x-data-grid` | live: `/casos` and 16 operator consoles through `data-table.tsx` | see section 9 |
| `@emotion/*`, `@mui/material-nextjs` | 0 or 1 direct imports but required by MUI | not dead |

Also stale: `next.config.mjs:16` justifies its build limits with "MUI X Premium", which the project forbids and does not have.

## 7. Question 5: icons

How they are made: the template shipped 431 Nexture SVG components (`icons/nexture`, 1.63 MB). A tsconfig alias (`tsconfig.json:23`) points `@/icons/nexture/*` at `icons/phosphor/*`, where 330 files wrap a Phosphor glyph from `@phosphor-icons/react/dist/ssr` and 101, generated by `scripts/generate-icon-stubs.mjs`, re-export the Nexture original. Screens import one file per icon (good: 158 distinct icons in 321 files).

The leak is the registry: `icon-registry.tsx` imports all 431 and is imported by the shell's menu, so **the full set is in the bundle of every dashboard page**: 310 Phosphor definitions with six weights each although two are used (979 KB raw, 180 KB gzip, measured) plus 101 Nexture components (360 KB source, 68 KB gzip). About 250 KB gzip for roughly 40 menu icons and one operator-typed module icon. 330 of the 431 Nexture files are unreachable (the alias hides them) and are residue.

## 8. Question 6: routes, splitting, and code loaded for screens never opened

- Every dashboard route is dynamic, correctly: the layout reads the session. The public site is dynamic too, incorrectly (3.4).
- Next splits by route; inside a route everything is static. There are 8 on-demand client imports in the whole app (2 PDF writers, 3 module sections, 1 panel, supabase in the support widget, GSAP). 56 panel, dialog and drawer files (17,786 lines) are imported statically by their screens.
- Loaded and never opened: the add-menu's panels on every page; the setup wizard on the home; every tab of the case screen; the 431 icons; the catalog of every screen on every page.

Per-route first-party code beyond the shell (source lines reachable; gzip of comment-stripped source as an upper bound): `casos/[id]` 51,347 lines, 328 KB; `inicio` 26,571, 171 KB; `configurar` 21,256; `atendimento` 12,751, 83 KB; `casos` 6,017, 41 KB plus the data grid (about 100 KB gzip, estimate).

**Estimated first load of `/inicio`: 0.8 to 0.9 MB gzip of JavaScript, 0.25 MB of HTML, 0.05 MB of CSS: about 1.1 MB compressed, 4 to 5 MB for the browser to parse, before anything is drawn.**

## 9. Starting over

Keep Next.js App Router, React 19, Tailwind 4, the tokens, next-intl, Phosphor, pt-BR, the accessibility bar and the no-paid-licence rule. Change the model.

1. **Three root layouts by route group**, each with its own `<html>`: the public site, the links by token, and the logged area. The site and the links get no theme provider, no toast provider, no menu state, no catalog.
2. **Server components by default; client islands for interaction.** A page streams its cards under `Suspense` (a slow or failed read costs one card, and content is in the first bytes); no overlay, no mount gate. Liveness is one small island that calls `router.refresh()`. Mutations are server actions with `useActionState`.
3. **One styling system**: Tailwind + tokens, no Emotion. Accessibility from headless MIT primitives (Base UI, Radix or React Aria) wrapped once in about 35 project components (button, field, select, dialog, drawer, menu, tooltip, tabs, alert, toast, table). `src/style` shrinks from 7,403 lines to the token files and a few hundred lines.
4. **No widget libraries for what is simple here**: tables rendered on the server with sorting, filter and page in the URL (a headless table only where columns are edited in place); charts as server-rendered SVG; native date inputs; own masks from `@flyee/fields`.
5. **Icons render on the server** as inline SVG, one import per icon; the menu maps its ~40 names explicitly; an operator-typed name is resolved on the server. No registry reaches a client bundle.
6. **Messages stay on the server.** The catalog is split by area; an island receives its strings as props or a picked namespace of tens of keys.
7. **Panels, dialogs and tabs load on first open.**
8. **The public site is static**, revalidated by tag when the operator edits content or plans.

Client components: about 200 to 250 files and 80 to 90 thousand lines (today 517 and 146 thousand), estimate from section 4.

JavaScript budget per route (gzip, a CI check with `next build` output; the framework's ~100 KB is the floor):

| Route | Budget | Today (estimate) |
|---|---|---|
| Public page | 115 KB JS, 20 KB HTML, 15 KB CSS | 220 to 260 KB JS, 270 KB HTML, 48 KB CSS |
| Link by token (phone) | 150 KB JS | 350 to 400 KB JS, 270 KB HTML |
| Logged shell | 170 KB JS | 650 to 750 KB JS |
| Ordinary screen, over the shell | 30 to 60 KB | 40 to 170 KB |
| Case, attendance, over the shell | 120 KB, panels lazy | 80 to 330 KB plus charts |
| First load of the home | about 220 KB | about 1.1 MB |

## 10. Order of work on the code that exists (each step stands alone)

1. Stop inlining the catalog on the public site and the token pages (a small picked set), then split `product` by area. Small to medium.
2. Replace the registry import in the menu with an explicit map of the menu's icons; resolve module icons on the server. Small. About 250 KB gzip off every dashboard page.
3. Remove the mount gate and the overlay (`content-wrapper.tsx`, `header.tsx`, `app/layout.tsx`). Small to medium, needs a visual walk.
4. Delete the dead dependencies, files and CSS of section 6. Small.
5. Lazy-load the add-menu panels, the setup views on the home, and closed dialogs. Small.
6. Give the public site and the token pages their own root layout; make the site static. Medium.
7. Move read-only views to server components screen by screen, home first. Large, incremental.
8. Replace MUI with headless primitives over Tailwind. Large; only worth doing together with step 7.

## 11. Not verified

- No production build: all bundle totals are estimates; the measured parts are source sizes and import graphs.
- Whether the second `NextIntlClientProvider` on public pages duplicates the catalog in the payload.
- Hydration time on a real phone (no device measurement).
- Tree-shaking of first-party lib modules: the gzip figures for first-party code are upper bounds.
