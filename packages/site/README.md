# @onejur/site

The firm's public site as OneJur builds it (M7, item E, "Aparecer"): the map of its pages, the head of each page, the static pages in the firm's colours, the sitemap and robots.txt, and the OAB's rule over what a page says. Pure: no I/O, no clock, no framework. The backend reads the firm's data, asks OneJur's AI for the words, and calls this package to check and to render; the files it returns are what the server serves.

## What is here

| File             | What it is                                                                                                                                                                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/types.ts`   | `SiteFacts` (what OneJur knows of the firm, only what may be public: the members who agreed to appear, the open vacancies, the approved articles), `SitePage` (a page of the map), `PageContent` (the words OneJur's AI wrote, in blocks a person can ask OneJur to rewrite one by one), `SiteFile` |
| `src/map.ts`     | `wantedPages(facts)`: the pages the site has, in the menu's order. `mapPages(facts, written)`: each with its title and description (a person's first, then the AI's, then OneJur's proposal from the facts), never past the limits and never repeated. `reviewMap(pages)`: what is wrong with a map |
| `src/head.ts`    | `headTags`: title, description, canonical (or noindex in a preview), the link's preview, and the structured data (`LegalService` and `WebSite` on the home, `Service` on an area, `Person` for who agreed to appear, `Article`, `JobPosting`, `BreadcrumbList`)                                     |
| `src/copy.ts`    | `checkPageCopy`, `checkArticleCopy`: the OAB's rule for a firm's content (`@onejur/rules/publicity`, kind `page`) over every text, saying where each finding is. `tidyCopy`: OneJur's copy rules mended in what the AI wrote (no dash, no exclamation mark, no emoji)                               |
| `src/colour.ts`  | `paletteOf(colour)`: the firm's colour, and the same hue darkened where words sit on it or it colours words, to 4.5:1 (WCAG 2.2, 1.4.3)                                                                                                                                                             |
| `src/privacy.ts` | The privacy page, written by code from the firm's data: no form, no cookie, no tracker, the access records the Marco Civil asks for, the WhatsApp conversation, the vacancies, the person's rights                                                                                                  |
| `src/render.ts`  | `renderPage`: one page, whole: one h1, the system's fonts, no script, no file from another host, the WhatsApp button with the greeting that tells OneJur the person came from the site (`whatsappHref`, `isSiteGreeting`). In a preview, noindex and each block's key                               |
| `src/files.ts`   | `buildSite`: an `index.html` per page, `404.html`, `sitemap.xml`, `robots.txt` and the images the pages use. `missingContent`: the pages whose words OneJur has not written yet                                                                                                                     |

`npm test -w @onejur/site` runs the tests, on the invented firm of `src/fixture.ts`.

## Rules

- **Only what may be public.** A member appears only after their own yes, with what they agreed to show; a vacancy only while open; an article only with the yes of the lawyer who signs it. The facts arrive filtered: this package never filters.
- **The rule finds, a person approves.** `checkPageCopy` reads words. A sentence that promises without them passes: whoever publishes reads the site first, and the screen says so.
- **Nothing runs in the visitor's browser.** No script but the structured data, no cookie, no tracker, no font or image of another host. The privacy page says exactly that, so a change here that adds any of it changes the privacy page too.
- **The firm's colour is its own.** It is used as it is wherever it is only a fill; where words need it to read, its hue is darkened, never replaced.

## What joins, and when

| What                                                                                                                    | When                                                         |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| The image of the link's preview drawn from the firm's colour and name (today: the logo, when it is a PNG, JPEG or WebP) | With the Artes of Conteúdo                                   |
| Forms                                                                                                                   | Round 8 of M7, after the legal opinion on soliciting clients |
