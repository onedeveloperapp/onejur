# ONE · platform facts for the redesign (runtime side)

Checked on 2026-12-08 against the public documentation pages named in each fact. Only public pages were fetched, with generic addresses; nothing of the project left the machine. The audit digest was searched by keyword for what it assumes about these platforms (not read line by line); `measured-extra.md` was read whole.

Status words: **confirmed** = the docs agree with what the audit or the designs assume; **differs** = they do not, or they settle an open question against a likely assumption; **unverified** = no page settled it, and what was looked at is said.

Numbers: "docs" = read on the page today; "measured" = from the audit or `measured-extra.md`; "estimated" = computed here, with the arithmetic shown; "assumed" = to confirm.

## Versions in the repository

Read from `apps/web/package.json`, the root `package.json` and the installed packages' own `package.json`.

| Package | Declared | Installed | Licence | Note |
| --- | --- | --- | --- | --- |
| next | 15.5.18 | 15.5.18 | MIT | 15.x is Maintenance LTS; security releases end 2027-01-31 (docs). 16.x is Active LTS. |
| react / react-dom | 19.2.3 (root override) | 19.2.3 | MIT | |
| next-intl | 4.13.1 | 4.13.1 | MIT | |
| @mui/material | 9.1.2 | 9.1.2 | MIT | |
| @mui/material-nextjs | 9.1.1 | | MIT | |
| @mui/lab | 9.0.0-beta.5 | | MIT | a beta package in production |
| @mui/x-data-grid, x-charts, x-date-pickers, x-tree-view | 9.7.0 | 9.7.0 | MIT | all four are on MUI X's community (MIT) list |
| @emotion/react, @emotion/cache | 11.14.0 | 11.14.0 | MIT | |
| @emotion/styled | 11.14.1 | | MIT | |
| tailwindcss, @tailwindcss/postcss | 4.1.10 | 4.1.10 | MIT | |
| typescript | 5.8.3 in apps/web | 5.8.3 in apps/web, 6.0.3 hoisted at the root | Apache-2.0 | two compilers in one tree, as CLAUDE.md warns |
| vitest | ^4.1.10 | 4.1.10 | MIT | |
| eslint | 9.29.0 | 9.29.0 | MIT | |
| @anthropic-ai/sdk | (packages/ai) | 0.132.1 | MIT | |
| @supabase/supabase-js | ^2.50.0 | 2.110.0 | MIT | |
| @supabase/ssr | | 0.7.0 | MIT | |
| TanStack Query, SWR | not installed | | MIT both | |

Repository facts a design depends on, read today:
- `apps/web/src/middleware.ts` exports a `matcher` and no `runtime`: in Next 15.5 that is the Edge runtime.
- `apps/web/next.config.mjs` sets no `staleTimes`, no `optimizePackageImports`, no `ppr`, no `output`; it sets `experimental.cpus: 1` and `webpackMemoryOptimizations`.
- `maxDuration` is declared in 10 files (7 at 60 s, one each at 30, 120, 300 s). Routes without it get the platform default.
- Both `app/layout.tsx:152` and `app/[locale]/layout.tsx:33` pass the whole `messages` to `NextIntlClientProvider`. The root layout awaits `getLocale()` and `getMessages()`.
- Prompt versions name three models: `claude-sonnet-5-5` (36 mentions in the migrations), `claude-haiku-5-5` (10), `claude-opus-5-5` (3). Prices are in `0043_ai_prices.sql` (checked 2026-10-22).
- `packages/ai/src/providers/anthropic.ts` already calls `client.messages.stream`; it sets no `cache_control` and uses no batch (audit ai-layer-3, ai-layer-7: 0 / 0).
- CI (`.github/workflows/ci.yml`): `ubuntu-latest`, Node 24, `NODE_OPTIONS=--max-old-space-size=6144`, `concurrency` with `cancel-in-progress: true`. `deploy.yml` starts on the same push and does not wait.

---

## 1. Vercel

### 1.1 What the free plan forbids · confirmed
The Terms of Service say: "You shall only use the Services under a Hobby plan for your personal or non-commercial use", and that Vercel may "disable or remove any Project or website deployment on the Hobby plan with or without notice". ONE has firms in production and sells a subscription: that is commercial use. Source: https://vercel.com/legal/terms (the Hobby paragraph), https://vercel.com/docs/limits/fair-use-guidelines.
Design: Vercel Pro (already on the owner's list) is a condition of staying on Vercel at all, not an optimisation. Any design that keeps Hobby "to save" is not open. Not verified: a search result's claim that Hobby content may be used for model training (not read in the terms text).

### 1.2 What the free plan includes per month · confirmed
Docs: 1,000,000 function invocations; 4 hours of active CPU; 360 GB-hours of provisioned memory; 100 GB fast data transfer; 10 GB fast origin transfer; 1,000,000 CDN requests; 5,000 image transformations; 100 deployments a day; 1 hour of runtime logs (Pro: 1 day); functions of 2 GB / 1 vCPU; one function region. Exceeding a limit pauses the feature, and a paused Hobby team "doesn't resume on its own"; a paused production answers `503 DEPLOYMENT_PAUSED`; "in most cases" the wait is 30 days. Source: https://vercel.com/docs/plans/hobby, https://vercel.com/docs/functions/usage-and-pricing.
Design: 360 GB-hours at 2 GB is 180 instance-hours a month, about 6 hours a day of one busy instance (estimated: 360 / 2 / 30). Work that keeps a function alive after the response (a 240 s draft in `after()`, the while-used sweeps of up to 200 s) spends that allowance, not the invocation count. The one hour of logs is why the audit could not read the stall of 2026-12-08.

### 1.3 Function duration · differs (settles the audit's open question)
Docs, with fluid compute (on by default for projects created after 2025-04-23): Hobby 300 s default and maximum; Pro 300 s default, 800 s maximum, 1,800 s in beta per function. The current pages list no limits for a project with fluid compute off: unverified (the old 10 s / 60 s Hobby figures are no longer on the pages read). Whether ONE's project has fluid compute on was not checked (assumed yes: it was created on 2026-10-21). Source: https://vercel.com/docs/functions/limitations, https://vercel.com/docs/functions/configuring-functions/duration, https://vercel.com/docs/fluid-compute.
Design: the audit asked which limit applies to `after()` on the dashboard routes that declare no `maxDuration`. Answer: 300 s unless the project's dashboard default was lowered. A 240 s draft fits only if the request before it took under 60 s; on the 7 routes that declare 60 s it is cut at 60 s. On Pro the same work could be given 800 s, but a worker is still the right place for minutes of work.

### 1.4 What happens to `after` / `waitUntil` work · confirmed
Docs: "Promises passed to waitUntil() will have the same timeout as the function itself. If the function times out, the promises will be cancelled." `after()` from `next/server` "share[s] that duration limit". Next's own page: "`after` will run for the platform's default or configured max duration of your route." `after` is stable since Next 15.1.0. Invocations already running on an old deployment keep going until they finish or reach their timeout. Source: https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package, https://vercel.com/docs/functions/configuring-functions/duration, https://nextjs.org/docs/15/app/api-reference/functions/after.
Design: `after()` is not a queue: work cut at the limit is lost with no retry, so every `soon()` must stay re-claimable by the worker (as rule 6 already requires). Memory stays billed until the last in-flight work ends.

### 1.5 Scheduled jobs · confirmed
Docs: 100 cron jobs per project on every plan. Hobby: at most once a day, fired anywhere inside the hour (±59 min); an expression that would run more often fails the deployment. Pro: once a minute, per-minute precision. The page calls Cron Jobs "a legacy feature" to be migrated to "Schedules". Source: https://vercel.com/docs/cron-jobs/usage-and-pricing.
Design: a five-minute clock cannot run on Hobby. On Pro it could, each beat being a function of up to 800 s, but a beat of 200 to 500 s (measured, background-work-4) on 2 GB costs provisioned memory; the VPS worker costs nothing more. Keep the worker.

### 1.6 The paid plan · confirmed
Docs: US$20 a month platform fee, which includes one deploying seat and US$20 of usage credit; each further deploying seat US$20; viewer seats free. Included: the lowest Flat Rate CDN tier (1 million CDN requests, 1 TB transfer). Beyond the credit, on demand: invocations US$0.60 per million; in São Paulo (`gru1`) active CPU US$0.221 an hour and provisioned memory US$0.0183 per GB-hour (the cheapest region, Cleveland, is US$0.128 and US$0.0106). Password protection of previews is US$20 a month per project. Spend alerts default to US$200. Source: https://vercel.com/docs/plans/pro-plan, https://vercel.com/docs/functions/usage-and-pricing.
Design: the audit's "about US$20 a seat" holds, for one seat (the commits are authored as one account). One function instance kept busy all month in São Paulo is about US$27 of memory (estimated: 2 GB x 730 h x 0.0183), so the credit covers a lightly used app and polling through functions is what would exceed it. A pulse every 2 s from one always-open tab is about 1.3 million invocations a month (estimated: 43,200 a day x 30), US$0.78 of invocations plus memory time: keep pulses off the functions (direct to the database API, or one stream).

### 1.7 Function regions · confirmed
Docs: `gru1` is São Paulo (AWS sa-east-1). New projects default to `iad1` (Washington). Hobby: one region; Pro: up to 5; Enterprise: all. Source: https://vercel.com/docs/regions, https://vercel.com/docs/functions/configuring-functions/region.
Design: functions in `gru1` with the database in us-east-1 pay the round trip on each of the 13 to 100 reads of a render (measured in the audit). Moving the database to São Paulo fixes that on any plan; São Paulo is also Vercel's most expensive compute region in the table read (about 1.7 times Cleveland: 0.221 / 0.128).

### 1.8 Where middleware runs · confirmed
Next 15 docs: "Middleware defaults to using the Edge runtime. As of v15.5, we have support for using the Node.js runtime" (`export const config = { runtime: 'nodejs' }`; experimental in 15.2, stable in 15.5.0). Vercel: routing middleware "runs globally before the cache"; with the `middleware.ts` convention the `runtime` must be set to `nodejs` to leave Edge. Middleware on the Edge runtime may use 50 ms of CPU on average. Source: https://nextjs.org/docs/15/app/api-reference/file-conventions/middleware, https://vercel.com/docs/routing-middleware, https://vercel.com/docs/limits/fair-use-guidelines.
Design: ONE's middleware is on Edge today (no `runtime` in the file; 103 kB, measured), running near the visitor and calling the auth server in Virginia on every matched request (audit). Verifying the session token locally against the published ES256 key removes that call on either runtime; the Node runtime is available in this exact version if a Node-only library is wanted. Not verified: in which region Node-runtime middleware executes on Vercel.

## 2. Next.js 15.5.18

### 2.1 Client router cache and `staleTimes` · confirmed
Docs (v15): `experimental.staleTimes`; `dynamic` default 0 s ("not cached"; it was 30 s before 15.0.0), `static` default 5 minutes (prerendered pages, or `prefetch={true}`). Layouts are cached and reused on navigation; loading states are reused for the `static` period; pages are not cached but are reused on browser back and forward. Still marked experimental in the Next 16 docs. Source: https://nextjs.org/docs/15/app/api-reference/config/next-config-js/staleTimes, https://nextjs.org/docs/15/app/guides/caching.
Design: the audit's reading (ux-data-flow, 0 s) is right. `staleTimes.dynamic: 30` is one line and makes forward navigation reuse a page for 30 s, but it is an experimental flag "not recommended for production", and stale pages then need the version stamp the audit proposes. Shared layouts are already not refetched on navigation, so the shell's reads repeat only on `router.refresh`, an action with `revalidatePath`, or a full load.

### 2.2 Server actions one at a time · confirmed
Next 15 docs: "Server Functions are designed for server-side mutations. The client currently dispatches and awaits them one at a time. This is an implementation detail and may change. If you need parallel data fetching, use data fetching in Server Components, or perform parallel work inside a single Server Function or Route Handler." React's docs say the same of frameworks; actions are POST only. TanStack's guide warns against a server action as a `queryFn` for this reason. Source: https://nextjs.org/docs/15/app/getting-started/updating-data, https://react.dev/reference/rsc/use-server.
Design: the 98 read actions (measured, ux-data-flow-3) queue behind each other and behind writes. Reads must be GET route handlers or direct reads under RLS; actions for writes only.

### 2.3 What `router.refresh` and `revalidatePath` re-render · confirmed in part
Docs: `router.refresh()` makes "a new request to the server, re-fetching data requests, and re-rendering Server Components", merging the payload without losing client state or scroll. `revalidatePath` in a Server Function "updates the UI immediately (if viewing the affected path). Currently, it also causes all previously visited pages to refresh when navigated to again. This behavior is temporary". With `type: 'layout'` it invalidates that layout and everything beneath. In a Route Handler it only marks the path for the next visit. `cookies.set` or `cookies.delete` in an action also invalidates the router cache. Source: https://nextjs.org/docs/15/app/api-reference/functions/use-router, https://nextjs.org/docs/15/app/api-reference/functions/revalidatePath, https://nextjs.org/docs/15/app/guides/caching.
Unverified in the docs: that the refreshed render always starts at the root layout (the audit's wording); the pages say "the current route" and "Server Components" without naming the segments.
Design: with 156 `router.refresh` and 210 `revalidatePath` call sites (measured), every write re-renders the route. A write that returns the changed card, and reads held in a client cache, are consistent with the docs; an action that also sets a cookie drops the whole client cache.

### 2.4 Streaming, Suspense and `loading` files · confirmed
Docs: `loading.js` wraps the segment in a Suspense boundary and is prefetched; "When streaming, a 200 status code will be returned"; after the headers are sent `redirect` and `notFound` cannot change the status. Self-hosted, a reverse proxy must not buffer the response (the docs give `X-Accel-Buffering: no` for Nginx). Source: https://nextjs.org/docs/15/app/api-reference/file-conventions/loading, https://nextjs.org/docs/15/app/guides/self-hosting.
Design: card-level Suspense inside the logged pages is safe. The project's rule of no loading boundary above a public page stays as it is: it is what keeps real 404s and redirects.

### 2.5 Several root layouts · confirmed
Docs: route groups allow multiple root layouts when there is no top-level `app/layout.js`; each defines `<html>` and `<body>`; "Navigating across multiple root layouts will cause a full page load". A root layout may sit under a dynamic segment (`app/[lang]/layout.js`). Source: https://nextjs.org/docs/15/app/api-reference/file-conventions/layout, https://nextjs.org/docs/15/app/api-reference/file-conventions/route-groups.
Design: separate root layouts for the public site, the pages by token and the logged area remove MUI, Emotion and the 996 kB catalog (measured) from pages that do not use them. The cost is a full load when crossing (site to sign-in, sign-in to the app), which already happens at sign-in. `app/[locale]` can be its own root.

### 2.6 Static versus dynamic · confirmed
Docs: "Dynamic APIs like `cookies` and `headers`, and the `searchParams` prop in Pages ... will opt a route out of the Full Route Cache". next-intl: with locale-based routing it "will currently opt into dynamic rendering when APIs like useTranslations are used in Server Components" unless `setRequestLocale` is called in each layout and page and `generateStaticParams` returns the locales (it calls `setRequestLocale` legacy next to `next/root-params`; whether `next/root-params` exists in Next 15.5 was not verified). When dynamic APIs are read the HTML carries `Cache-Control: private`. Source: https://nextjs.org/docs/15/app/guides/caching, https://next-intl.dev/docs/routing/setup.
Design: every route is dynamic today, the public site included (measured, route table), because the one root layout resolves the locale and the catalog per request. A public root layout that reads no header or cookie, with `setRequestLocale` and `generateStaticParams`, lets the site be prerendered and served from the CDN with zero function time. A static public page cannot read the session to change its header: that part must be a client island.

### 2.7 Partial prerendering and the cache directives · differs (not usable in this version)
Docs (v15): `ppr` carries the badge "Canary" ("currently available in the canary channel"; `ppr: 'incremental'` with `experimental_ppr` per route); `use cache` is "Canary" and experimental (`useCache` / `dynamicIO` flags). Next 16.0.0 stabilised them as the top-level `cacheComponents` option, which makes PPR the default. Next 15 is in Maintenance LTS and its security releases end on 2027-01-31. Source: https://nextjs.org/docs/15/app/api-reference/config/next-config-js/ppr, https://nextjs.org/docs/15/app/api-reference/directives/use-cache, https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents, https://nextjs.org/support-policy.
Design: no design may count on a static shell with streamed holes or on `'use cache'` while ONE is on 15.5.18. In this version the tools are `unstable_cache` / fetch cache with tags, React `cache`, Suspense, and static rendering per route. The move to Next 16 is due within about eight weeks for security support whatever the redesign decides, so the redesign should be planned on 16 and the upgrade counted as its own work item (effort not estimated here; the v16 upgrade guide was not read).

### 2.8 `optimizePackageImports` defaults · confirmed
Docs: optimised by default: `@mui/material`, `@mui/icons-material`, `date-fns`, `lodash-es`, `recharts`, `lucide-react`, `rxjs`, `react-icons/*` and others. Not on the list: any `@mui/x-*` package, `@mui/lab`, notistack. Source: https://nextjs.org/docs/15/app/api-reference/config/next-config-js/optimizePackageImports.
Design: `@mui/material` barrel imports are already handled, so the 650 to 772 kB first loads (measured) are real use, not barrel waste. Adding the four `@mui/x-*` packages and `@mui/lab` to `experimental.optimizePackageImports` is a cheap test; the gain is unverified until a build is measured.

### 2.9 `maxDuration` per route · confirmed
Docs: `export const maxDuration = N` in `layout.tsx`, `page.tsx` or `route.ts` (Next 13.4.10+); "By default, Next.js does not limit the execution of server-side logic"; the platform applies it. Not verified in this pass: that a server action takes the `maxDuration` of the page it is called from. Source: https://nextjs.org/docs/15/app/api-reference/file-conventions/route-segment-config.
Design: a design can cap interactive routes low (10 to 15 s) so a slow database fails fast, and give long limits only to the few routes that need them; self-hosted, Next applies no limit by itself.

## 3. next-intl 4.13.1

### 3.1 How messages reach client components · confirmed
Docs: "Providing all messages to the client side is the easiest way to get started, therefore next-intl automatically does this when you render NextIntlClientProvider"; `locale`, `messages`, `now`, `timeZone` and `formats` are inherited when the provider is rendered by a Server Component. "If you pass messages to NextIntlClientProvider, Next.js will emit them during the streaming render to the markup of the page ... This can contribute to the total blocking time". Source: https://next-intl.dev/docs/usage/configuration, https://next-intl.dev/docs/environments/server-client-components.
Design: the audit's finding holds (the whole catalog in every HTML document), and removing the explicit `messages={messages}` prop would change nothing, because all messages are inherited by default. It has to be an explicit subset or `null`.

### 3.2 Passing only some namespaces · confirmed
Docs: `messages={null}` at the root passes none; a nested provider passes a subset, `messages={pick(messages, ['Navigation'])}`; nested providers inherit, but "individual props are treated as atomic, therefore e.g. messages need to be merged manually". Automatic tree-shaking of messages and ahead-of-time compilation are named as "research areas"; the plugin has an experimental `messages.precompile` and an experimental `extract`. Source: same two pages, https://next-intl.dev/docs/usage/plugin.
Design: one provider per area with its namespaces (the shell's, then each screen's), since 96% of the catalog is the `product` namespace (measured). The split has to be by sub-namespace of `product`, per route, and a nested provider must merge the shell's messages by hand. Unverified: whether the second provider in `app/[locale]/layout.tsx` duplicates the catalog in the payload (no page settles it; a build must be measured).

### 3.3 Server-only translation · confirmed
Docs: `getTranslations` (async) and `useTranslations` in Server Components run on the server, and the preferred pattern is "Passing translated labels to Client Components" as props or children; messages used only that way are never sent. Source: https://next-intl.dev/docs/environments/server-client-components.
Design: with 90% of component lines under `"use client"` (measured), most strings need the client catalog today. Each screen moved to server rendering shrinks its namespace on the wire.

## 4. MUI 9.1.2 and the alternatives

### 4.1 MUI in server components · confirmed
Measured in the installed package: 164 of 174 component files of `@mui/material` start with `'use client'` (Button, Box and Typography included). A Server Component file may import and place them, but they render and hydrate as Client Components, need the Emotion cache provider of `@mui/material-nextjs`, and take only serialisable props (the MUI page notes Next 16 rejects a function such as `component={Link}` passed from a Server Component). Source: https://mui.com/material-ui/integrations/nextjs/, the package files.
Design: no screen built of MUI components ships zero JavaScript for them, however the page is split. 2,733 `Box` and 1,971 `Typography` elements (measured) are client components used for layout; replacing those two with plain elements and Tailwind is mechanical and needs no new library.

### 4.2 What Emotion costs · confirmed (in words, no number)
MUI's own page: Emotion "has some performance drawbacks when it comes to frequent re-renders because the style recalculation happens on the client-side. It also does not fully support React Server Components". No page gives a cost in milliseconds or kilobytes: unverified, as in the audit. Source: https://mui.com/material-ui/migration/migrating-to-pigment-css/.

### 4.3 A zero-runtime engine for MUI · differs from any design that counts on one
MUI's 2026 update: "Pigment CSS remains in alpha phase and is currently on hold ... is not being developed at the moment"; the team's foundational work went to Base UI. Pigment CSS is absent from the v9 documentation index; its migration guide targets v6 and v7. Material UI documents CSS layers and a Tailwind CSS v4 integration instead. Source: https://mui.com/blog/2026-and-beyond/, https://mui.com/material-ui/llms.txt.
Design: there is no path to MUI without Emotion. The choice is to keep MUI with Emotion (and cut where it is used), or to leave MUI. "Switch the engine" is not an option.

### 4.4 Headless alternatives · confirmed
Base UI: MIT, stable since v1.0.0, latest v1.9.0, package `@base-ui/react`, unstyled, works with Tailwind, from the authors of Radix, Material UI and Floating UI. Radix Primitives: MIT. React Aria (react-spectrum): Apache-2.0. None needs a paid licence. Source: https://base-ui.com/react/overview/about, https://base-ui.com/react/overview/releases, the LICENSE files of mui/base-ui, radix-ui/primitives, adobe/react-spectrum.
Design: the frontend auditor's proposal (Tailwind and tokens over headless primitives) meets rule 16. What a headless library does not give is a data grid, charts, a date picker with a calendar and a tree view: those stay on MUI X's MIT packages (which bring MUI and Emotion to the routes that use them) or are built. A cross-screen change of components is also a visual change the owner validates on a canvas first.

### 4.5 Which MUI X packages are MIT · confirmed
Docs: the community plan, "published under an MIT license and it's free forever": `@mui/x-data-grid`, `@mui/x-date-pickers`, `@mui/x-charts`, `@mui/x-tree-view`, `@mui/x-scheduler`. Commercial: the `-pro` and `-premium` packages. Source: https://mui.com/x/introduction/licensing/.
Design: the four in the repository are all MIT (also the `license` field of each installed package). The comment in `next.config.mjs` about "MUI X Premium" is residue, as the audit says.

## 5. A client cache with the App Router

### 5.1 TanStack Query · confirmed
MIT. Docs: a `QueryClientProvider` in a client component; data prefetched in Server Components and handed over with `dehydrate` and `HydrationBoundary` (or `initialData`); since v5.40.0 pending queries can be dehydrated, so a prefetch need not be awaited and streams with Suspense. The guide warns: "We do not recommend using Next.js Server Actions to fetch data in a queryFn ... Server Actions run serially". Source: https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr.
Design: a client cache fits server components, provided its reads are GETs (route handlers or the database API under RLS), which is what 2.2 already requires. It is a new dependency and a second source of truth beside the router cache: one rule must say which reads live where.

### 5.2 SWR · confirmed
MIT (Vercel). Docs: hooks (`useSWR`, `useSWRInfinite`, `useSWRMutation`) are client only; `SWRConfig`, `preload` and `unstable_serialize` may be imported in Server Components to pass fallback data. Source: https://swr.vercel.app/docs/with-nextjs.
Design: smaller than TanStack Query and enough for "one key per card, revalidate on focus, mutate after a write"; TanStack adds streaming hydration and finer invalidation. Either is licence-clean.

## 6. GitHub Actions

### 6.1 Included usage and the price beyond · differs in form (dollars, not minutes)
Docs: GitHub Free includes US$12 of compute a month for private repositories (GitHub Pro and Team: US$18); a standard Linux 2-core runner costs US$0.006 a minute, so US$12 is 2,000 Linux minutes (estimated: 12 / 0.006; the page's own guide is US$300 = 50,000 minutes). Each job is rounded up to a whole minute. Public repositories are free. Artifacts: 500 MB; cache: 10 GB per repository. Source: https://docs.github.com/en/billing/concepts/product-billing/github-actions, https://docs.github.com/en/billing/reference/actions-runner-pricing.
Design: one push runs `verify` 22 min 35 s, `database` 15 min 15 s and the deploy 7 to 10 min (measured): 23 + 16 + 8 to 11 = 47 to 50 billed minutes, about US$0.29 (estimated). The included US$12 covers about 41 pushes a month (estimated: 2,000 / 48); beyond that each push is about US$0.29, so 200 pushes a month is about US$46 over (estimated). Assumed: the repository's owner is on GitHub Free and the deploy is one job; neither was checked. Halving CI time halves this; a self-hosted runner is free of charge by the docs but would put CI on the VPS.

### 6.2 The runner CI gets · differs from what the workflow assumes
Docs: for a private repository `ubuntu-latest` is 2 cores, 8 GB of RAM, 14 GB of disk (16 GB of RAM is for public repositories). Source: https://docs.github.com/en/actions/reference/runners/github-hosted-runners.
Design: the type check runs with a 6,144 MB heap limit on an 8 GB machine and takes 13 min 41 s of the 22 (measured). The audit's remedies (ESLint without the type program, project references or a split type check) attack the right step. A 4-core runner is US$0.012 a minute, which pays only if it more than halves the time, and larger runners draw from included usage only on Team plans.

### 6.3 Caches · confirmed
Docs: 10 GB per repository, entries unused for 7 days are removed, then oldest-accessed first; a cache created on a pull request is scoped to that pull request. Source: https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching.
Design: caching `.next/cache`, the TypeScript build info and the embedded PostgreSQL build fits in 10 GB. Pushes go straight to `main`, so caches written there are readable by every later run.

### 6.4 Making the deploy wait for the checks · confirmed
Docs: a `concurrency` group allows one running and one pending run; `cancel-in-progress: true` cancels the running one; `queue: max` keeps up to 100 pending and cannot be combined with `cancel-in-progress: true`. `on: workflow_run` (types `completed`) starts a workflow after another one; it runs with the default branch's last commit (so the deploy must check out `github.event.workflow_run.head_sha` and test `conclusion == 'success'`), the file must be on the default branch, and chains stop at three levels. The other way, jobs of one workflow tied by `needs`, is standard syntax whose page was not fetched in this pass. Source: https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency, https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run.
Design: today a failed CI and a successful deploy of the same commit happened (measured, 2026-12-06). One workflow with `verify` and `database` in parallel and `deploy` after both is the simplest fix; it adds the checks' time to every publish (22 min today), which is the real reason to shorten CI first. CI's `cancel-in-progress: true` means that with frequent pushes an intermediate commit is never checked; a deploy group should not cancel a deploy in flight.

## 7. Anthropic API

### 7.1 List prices of the models the prompt versions name · confirmed
Docs, per million tokens, input / output: Claude Opus 5.5 US$4 / US$20; Claude Sonnet 5.5 US$2 / US$10; Claude Haiku 5.5 US$0.10 / US$0.50 for prompts up to 100,000 tokens and US$0.50 / US$2.50 above. The ids `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` are current. The repository's price book (0043) has exactly these, the long-context tier included. Source: https://platform.claude.com/docs/en/about-claude/pricing, https://platform.claude.com/docs/en/about-claude/models/overview.
The real ratio between tiers: Opus : Sonnet : Haiku = 40 : 20 : 1 on input and on output. Sonnet is half of Opus; Haiku is one twentieth of Sonnet. Above 100,000 prompt tokens Haiku is five times dearer and the ratio is 8 : 4 : 1.
Design: the lever is Sonnet to Haiku (20 times), not Opus to Sonnet (2 times). 36 of 49 model mentions in the prompt versions are Sonnet (measured): each classification, routing or extraction task moved to Haiku, with escalation of what it marks unsure, cuts that task's cost by up to 95%. Opus for the piece costs only twice Sonnet. A prompt over 100,000 tokens must not go to Haiku without a look: the whole request is billed at the higher tier.

### 7.2 Prompt caching · differs in one number (the read price)
Docs: a prefix is marked with `cache_control: {"type": "ephemeral"}` on a content block (up to 4 breakpoints), or once at the top level of the request (automatic caching, the breakpoint moving with the conversation). The prefix order is `tools`, `system`, `messages`. Lifetime 5 minutes, refreshed free on each use, or 1 hour with `"ttl": "1h"`. Price multipliers on base input: write 1.25 (5 min) or 2 (1 h); read 0.05 for Opus 5.5 and Sonnet 5.5 (US$0.20 and US$0.10 per million), 0.1 for Haiku 5.5 (US$0.01). Minimum cacheable prompt: 512 tokens for all three models; a shorter prefix is processed uncached with no error. Caches are isolated per organisation and per workspace. Changing the thinking configuration or `output_config.effort` invalidates the cache. Break-even: one read (5 min) or two reads (1 h). Source: https://platform.claude.com/docs/en/build-with-claude/prompt-caching, the pricing page.
Design: a read costs 5% of input on the two models that carry most of the spend, so a stable prefix reused within the lifetime is nearly free; the audit's estimates (30 to 40% on the conversation, 50 to 70% on the robot) are conservative for the cached share. The robot's 13.8 thousand-character system prompt (measured) is about 3,500 tokens (estimated at 4 characters a token), far above the 512 minimum. Conditions: stable content first (the audit found the library last and the firm profile sorted after the messages), one effort per task, and the ledger must record `cache_creation_input_tokens` and `cache_read_input_tokens` with their own rates, or cost is misreported. A cache shared between firms is the platform's own prompt and schema only: never put one firm's data in a prefix meant to be shared.

### 7.3 Message Batches · confirmed
Docs: 50% off input and output (Opus 5.5 US$2 / US$10, Sonnet 5.5 US$1 / US$5, Haiku 5.5 US$0.05 / US$0.25); "most batches finishing in less than 1 hour"; results when all are done or at 24 hours, when unfinished requests expire; up to 100,000 requests or 256 MB a batch; results kept 29 days; `custom_id` of 1 to 64 characters from letters, digits, hyphen and underscore; batch and cache discounts combine, and the docs advise the 1-hour cache for batches. Source: https://platform.claude.com/docs/en/build-with-claude/batch-processing, the pricing page.
Design: a job id (a UUID, 36 characters) is a valid `custom_id`. Only work nobody waits on for up to a day qualifies (the audit lists it: the first reading of 30 days of publications, weekly content, site articles, marketing readings). The worker needs a poll for results and a rule for requests that expire. At 1,077 runs in seven weeks (measured) the saving today is cents; it is a design for the 50-firm scale.

### 7.4 Streaming with structured output · confirmed
Docs: `output_config.format` with `type: "json_schema"` on the stable Messages API; "Structured outputs also work with streaming. As responses arrive in stream events, you need to accumulate the full response before deserializing the JSON". The first use of a schema pays a compilation delay; compiled grammars are cached 24 hours from last use; limits include 16 parameters with union types and a 180 s compilation timeout. Source: https://platform.claude.com/docs/en/build-with-claude/structured-outputs.
Design: a JSON answer streams as text that cannot be parsed until it ends, so "show the fields as they arrive" needs either a tolerant partial parser in ONE's code or the shape the audit proposes: free text streamed to the screen, then a short structured tail. Schemas should be stable per prompt version (a new schema pays the compilation again) and light on optional and nullable fields.

## 8. Next.js on one's own server

### 8.1 What works · confirmed
Docs: `next start`, or `output: 'standalone'` (a `.next/standalone` folder with a minimal `server.js`; `public` and `.next/static` are copied by hand; in a monorepo `outputFileTracingRoot` must point at the repository root). Self-hosted with no configuration: image optimisation (through sharp; glibc systems may need a memory-allocator setting), middleware, ISR and the caches (in memory, 50 MB by default, and on disk, per instance), streaming (proxy buffering off), `after` (the server waits for pending callbacks on SIGINT or SIGTERM), experimental PPR. Version skew is handled by a `deploymentId`. Source: https://nextjs.org/docs/15/app/guides/self-hosting, https://nextjs.org/docs/15/app/api-reference/config/next-config-js/output.

### 8.2 What is lost · unverified as a list (inferred from Vercel's features, no page states it)
From the Vercel pages read: the CDN in front of static files and prerendered pages, middleware "globally before the cache", a preview deployment per pull request with its own address, instant promotion and rollback between deployments with old invocations left to finish, managed TLS and DDoS mitigation, per-route `maxDuration` enforcement (Next applies none by itself), and the build machines (8 GB on Vercel; the VPS has about 10 GB available, measured).
Design: for an audience in Brazil served from Campinas, the CDN and global middleware matter little once the database is also in Brazil; previews, rollback and a zero-downtime swap are what must be rebuilt (two containers behind the edge Caddy and a health check: effort to estimate by the design that proposes it). It removes the duration limit, the invocation and memory metering and the commercial-plan question, and puts the app, the worker and the other product on one machine: one failure domain. The honest comparison is Vercel Pro at US$20 a month plus usage against the days to build and keep that pipeline.

## 9. Self-managed Postgres: what point-in-time recovery needs

### 9.1 PostgreSQL itself · confirmed
Docs (v17, 25.3): `wal_level` = `replica` or higher (changed only at server start), `archive_mode = on`, an `archive_command` or `archive_library`; a base backup; and "a continuous sequence of archived WAL files that extends back at least as far as the start time of your backup". A quiet server needs `archive_timeout` to bound how much can be lost. Recovery restores the whole cluster, never one database or one firm. Archiving must be set up and tested before the first base backup. Source: https://www.postgresql.org/docs/17/continuous-archiving.html.

### 9.2 pgBackRest · confirmed
User guide (2.60.1): a stanza per cluster; `archive_command = 'pgbackrest --stanza=<name> archive-push %p'` with `archive_mode = on`; a repository (local, S3-compatible, or a dedicated repository host); full, differential and incremental backups; retention (`repo1-retention-full`); repository encryption (`repo1-cipher-type=aes-256-cbc`); a `check` command that validates archiving; a point-in-time recovery section. Its licence was not read on the page (not verified). Source: https://pgbackrest.org/user-guide.html.

### 9.3 WAL-G · confirmed
Docs: `wal-push` as the `archive_command`, `wal-fetch` as the `restore_command`, `backup-push` and `backup-fetch` for base backups, S3-compatible storage with the same bucket and prefix for WAL and backups, `wal-verify` for the integrity of the WAL sequence. Source: https://github.com/wal-g/wal-g/blob/master/docs/PostgreSQL.md.

Design, for judging a cost-first proposal: the tools are free and mature, and the work is operations, not software: object storage off the VPS, a schedule of base backups, an alarm when archiving fails (WAL then fills the disk), a restore rehearsed on a second machine, and major-version upgrades. ONE also uses the vendor's Auth, Storage and PostgREST (measured in the audit), so leaving the managed database means self-hosting those too; that side belongs to the database platform facts, not to this file. With lawyers' deadlines and the two credential custodies in this database, the saving has to be weighed against one developer being the only person able to restore it.

## What no page settled

- Function limits on Vercel with fluid compute off, and whether ONE's project has it on.
- The region where Node-runtime middleware executes on Vercel.
- Whether a refresh always re-renders from the root layout, and whether a server action inherits its page's `maxDuration`.
- Whether the second `NextIntlClientProvider` duplicates the catalog in the payload; whether `next/root-params` is available in Next 15.5.
- Emotion's cost in milliseconds; the gain of adding `@mui/x-*` to `optimizePackageImports`.
- The GitHub plan of the repository's owner; the number of jobs in the deploy workflow.
- pgBackRest's licence; the list of what self-hosting Next.js loses (inferred).
- The effort of the Next 16 upgrade.
