# OneJur's browser extension: filing in the lawyer's own session

The extension is the second of the three ways to file: OneJur's own browser with the lawyer's court login, which the lawyer hands over; **this extension, on the session the lawyer opened with their own login, password and second factor**; or by hand with OneJur's package and guide. In the lawyer's browser nothing of the login passes through OneJur: the lawyer enters, and the extension does the typing.

It lives inside `apps/web` as the worker does (`apps/web/worker/`): its logic is the robot's code (`src/domains/tribunais/robot/`, tested by vitest in jsdom), its glue is here, and `build.mjs` bundles it with esbuild. Version 0.7.0 is OneJur's first, ported from the extension ONE had at 0.6.0.

## What it does

The lawyer chose, in OneJur, to file at a system through the extension, and approved there a batch of ready packages of lawsuits they sign. In Chrome, the toolbar's button opens the extension's panel beside the court's screen (`panel.html`, `src/panel.ts`), where it stays while OneJur files.

- **Linking, once** (`Ligar ao OneJur`): the lawyer types the code of seven letters OneJur shows them where they chose the extension, valid ten minutes. OneJur answers a token the extension keeps in the browser (`chrome.storage.local`, key `onejurLink`), kept as its hash alone on OneJur's side; unlinking in OneJur ends it. Nothing of the court's login, password or code ever passes through the extension's calls.
- **The situation**: who the extension is linked to, the batches the lawyer approved for it, with how many lawsuits each holds and whether OneJur still learns the system, and the extension's version. Below the least version OneJur gives work to, the lists come empty and the panel says how to update (extract the new zip over the same folder, then reload the extension's card in `chrome://extensions`; the link stays).
- **Filing a batch** (`Protocolar`): on the court's tab in front, where the lawyer is logged in; a tab of another system is refused with what to open. Lawsuit by lawsuit, OneJur reads each screen as structure (`robot/capture.ts`, never a value nor a person), follows the system's map or asks its AI through OneJur, checks the plan, and acts on the court's tab through the content script (`src/driver.ts` over `robot/act.ts`). The package's files come from links OneJur hands. The run is `robot/batch-run.ts` over `robot/runner.ts`, the same runner OneJur's own browser uses.
- **Before sending, while OneJur learns the system**: the filing is held at the first button that may send, and the panel asks the lawyer's word ("Protocolar esta ação" or "Parar o lote"). The word may also come from OneJur, or from the lawyer's own press on the court's screen.
- **What only the lawyer can do** pauses the batch, with what to do on the court's screen and "Continuar" or "Parar o lote": the court asks the login again, asks its code, refuses a datum, or OneJur cannot go on in a screen. A court's own dialog ("confirma?") waits for the lawyer to answer it on the screen.
- **What comes back to OneJur**: the number the court's receipt shows, read by the extension's code, and the court's screen as read, kept as the receipt. A filing whose answer cannot be read once it may have gone is unknown, stops the batch, and the panel says where to look before anything of it goes again.
- **Stopping**: "Parar o lote" in the panel, or in OneJur. Closing the panel in the middle stops the run.

OneJur's side is `/api/extensao/v1/...` (`robot/extension-protocol.ts`, `robot/one-api.ts`); every call says the extension's version in `X-OneJur-Extensao`. The content script exposes `__onejurCapture`, `__onejurAct`, `__onejurText` and `__onejurStill` in each frame, the names OneJur's own browser gives the same functions (`robot/page-script.ts`).

### Not ported from ONE's 0.6.0

- **The lookups** of a filing that may be at the court (ONE's 0.5 and 0.6): the panel's "Conferir no" boxes, "Procurar agora", the lookup on opening, the background lookups in a tab of its own with no panel open, the "Procurar sozinha" choice and the lock that kept one robot at a time. OneJur has no `lookup-run.ts` nor `background-lookups.ts`; the robot's `lookup.ts` and the API's `consultas/...` calls stay in the app for when they are ported.
- **The diagnosis** of ONE's 0.1 ("Mapear as telas do tribunal": a screen's structure and the recorded path saved to a file). OneJur learns a system's screens at its first filing there.
- With both gone, the background only opens the panel, and nothing is kept in `chrome.storage.session`.

## OneJur's origin, and the stand-in court

`build.mjs` takes OneJur's origin at build time: `--origin <address>`, or `ONEJUR_ORIGIN`, or `http://localhost:3201` (OneJur on a development machine). It must be https, except on `localhost` or `127.0.0.1`, and goes into the manifest's hosts beside the courts'. A **development build** (an origin on the machine itself) also runs on OneJur's stand-in court (`robot/stand-in-court.ts`), which the app serves at `<origin>/tribunal-substituto` (`/tribunal-substituto/sso/login-actions/authenticate`, `/tribunal-substituto/sso/login-actions/otp`, `/tribunal-substituto/tribunal?acao=...`): the content script runs there, the driver reads its frames although the capture names no system for them, and the panel takes its tab for any batch's system (`src/stand-in.ts`). Any other build knows the courts' hosts alone.

## Build, load, package, smoke

1. `node apps/web/extension/build.mjs [--origin <address>] [--out <folder>]` (from the repository's root, from `apps/web` or from here) writes `apps/web/extension/dist/` (git-ignored). It refuses a `manifest.json` whose courts differ from `COURT_SYSTEMS` in `robot/capture.ts`, and copies `icon-128.png`, the 128 px icon the brand's script derives from the mark (`npm run brand:assets`, from `apps/web/public/brand/mark-light.svg`); the official identity replaces the masters and runs the script, never this file by hand.
2. In Chrome, `chrome://extensions`, turn on the developer mode, "Carregar sem compactação", and choose `dist/`.
3. `node apps/web/extension/package.mjs [--origin <address>]` builds it into a folder of its own and writes `apps/web/public/extensao/onejur-extensao.zip`, which OneJur serves at `/extensao/onejur-extensao.zip`, every file inside one folder `onejur-extensao/`. A zip for lawyers is built with OneJur's production origin; with a local one it says it is a development zip. The Chrome Web Store (unlisted, in OneJur's name) is the owner's (D33).
4. `node apps/web/extension/smoke.mjs` builds its own copy calling a stand-in of OneJur it serves on `127.0.0.1`, with the stand-in court under `/tribunal-substituto` on the same origin, refuses every request to any other host, loads the extension in Playwright's full Chromium, and checks: the lawyer's own sign-in at the court, the link by code, the batch listed, the facts typed, nothing posted to the court before the lawyer's word, the petition posted after it, the court's "confirma?" answered by the lawyer, the number and the receipt brought back, the version said in every call, and the screens and path holding no value or person. An extension loads only in the full Chromium, never in the headless shell: with none installed (`npx playwright-core install chromium`) it says so and ends without failing; `ONEJUR_SMOKE_CHROMIUM` names another Chromium's executable.
5. **For the Chrome Web Store (D33):** `node apps/web/extension/package.mjs --loja` writes `apps/web/extension/loja/onejur-extensao-<version>.zip` (git-ignored), every file at the zip's root and calling `https://onejur.com.br` unless `--origin` names another https address, and `node apps/web/extension/smoke.mjs --capturas apps/web/extension/loja/capturas` writes the store's three screenshots of 1280x800 on the same run as the smoke. `build.mjs` refuses a name over 75 characters and a description over 132, the store's limits. The account, the texts to paste and the upload are in `docs/operacao/extensao-na-loja.md`.

Its permissions are `storage` (the link), `scripting` (reading and acting on the court's frames) and `sidePanel`. Type-check it with `node node_modules/typescript/bin/tsc --noEmit -p apps/web/extension/tsconfig.json`.

## The systems

- **eproc of TJSP** (`eproc1g.tjsp.jus.br`): login and password or a certificate, both with an authenticator app's six digits. "Petição Inicial" opens "Peticionamento Eletrônico" in five steps (process, subjects, plaintiffs, defendants, documents), then "Finalizar", a summary and "Confirmar ajuizamento". PDFs go plain: the login signs (Resolução 963/2025, art. 19, sole paragraph).
- **Projudi of TJGO** (`projudi.tjgo.jus.br`): CPF and password and a code by e-mail, the PDPJ, or a certificate. The files go already signed (`.p7s`), which OneJur does with the lawyer's cloud signature.
- **eproc of TJRJ** (`eproc1g.tjrj.jus.br`): login, password and an authenticator app's code; the same five steps as TJSP's. Not turned on until its Aviso Normativo Conjunto TJ/CGJ 19/2026 is read.
- **PJe of TJRJ** (`tjrj.pje.jus.br`): every document is signed with the lawyer's certificate on their own computer (PJeOffice), so OneJur files here by the extension alone, never from its own browser.
- **Projudi of TJBA** (`projudi.tjba.jus.br`, since 0.8.0, 2026-12-18): login and password, where the small-claims courts take new lawsuits (the Projudi-BA's notice of 03/12/2026). Its screens are learned at the first filing there, which stops at the court's summary for the lawyer's word.

## The courts' written rules (checked before a screen is automated)

- **The CNJ** (Portaria 316/2024, art. 9, § 1, II and V) lets a court block a lawyer for automated routines that simulate human behaviour or work around a system's restrictions. It does not forbid; the extension fills and sends at the pace the court's system takes, never disguised, never working around a restriction (no captcha solved, no limit dodged).
- **TJSP** (Resolução 963/2025): the credentials' secrecy (art. 18, I) and no overload nor unauthorized consultation robots (art. 18, V); improper use is answered by a preventive block (art. 37).
- **TJGO** (Resolução 59/2016, art. 11) and **TJRJ** (Ato Normativo TJ 9/2010): the credentials are personal and non-transferable, which the extension never touches.
- **TJBA** (the lawyer's adhesion term to the Projudi-BA): the password is "de uso pessoal, intransferível e confidencial, não podendo ser revelada a quem quer que seja". The extension never touches it; OneJur's own browser holds it as the lawyer's sealed court login, a risk the owner accepted on 2026-12-18.
