---
paths: ["apps/web/**", "packages/**"]
---

# apps/web boundaries

- `apps/web` is the only app in this repo. Code shared between the app, the worker and the tooling lives in `packages/*`.
- Code lives in vertical slices (`apps/web/src/domains/<name>/`): every read in `queries.ts`, every write in `commands.ts` through `action(schema, handler)`, the screens in `views/`, the job handlers in `work/`. The `db` module enters only `queries.ts` and `commands.ts`. A domain imports another only through its `index.ts`; a module (Direito do Passageiro is `pax`) reaches the core only through its registry, and the core never imports a module.
- A page or a route never talks to a vendor directly: it goes through the package adapter (real, fake, contract test), and a write through a command in one transaction with its audit event.
- Domain rules that decide something (forum, deadlines, prescription, eligibility, the state of a case) live in `packages/rules` as pure functions with tests, never inside a page, a route, a command or SQL.
- A job handler (`work/`) never imports `next/*`: the worker is bundled from the same code by esbuild.
- Do not redefine theme tokens locally: they come from `@onejuri/design-tokens`.
