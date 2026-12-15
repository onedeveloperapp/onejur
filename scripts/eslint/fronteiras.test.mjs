// The boundaries rule on what it lets through and what it refuses (run by npm run test:lint, on node:test).
import path from "node:path";
import { after, describe, it } from "node:test";
import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import onejur from "./fronteiras.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.afterAll = after;

const SRC = path.resolve(import.meta.dirname, "../../apps/web/src");
const at = (rel) => path.join(SRC, ...rel.split("/"));
const WORKER_ENTRY = path.resolve(import.meta.dirname, "../../apps/web/worker/main.ts");

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser, sourceType: "module" } });

tester.run("fronteiras", onejur.rules.fronteiras, {
  valid: [
    { filename: at("domains/casos/commands.ts"), code: `import { write } from "../../infra/db.ts";` },
    { filename: at("domains/casos/queries.ts"), code: `import { read } from "../../infra/db.ts";` },
    { filename: at("domains/financeiro/queries.contas.ts"), code: `import { read } from "../../infra/db.ts";` },
    { filename: at("domains/financeiro/commands.contas.ts"), code: `import { write } from "../../infra/db.ts";` },
    { filename: at("infra/action.ts"), code: `import { write } from "./db.ts";` },
    {
      filename: at("app/(app)/inicio/page.tsx"),
      code: `import { readMarks } from "../../../domains/plataforma/index.ts";`,
    },
    { filename: at("app/(app)/inicio/page.tsx"), code: `import type { Claims } from "../../../infra/db.ts";` },
    {
      filename: at("app/(site)/ajuda/page.tsx"),
      code: `import { HelpSearch } from "../../../domains/site/client.ts";`,
    },
    {
      filename: at("app/(app)/admin/artigos/page.tsx"),
      code: `import { ArticleForm } from "../../../../domains/site/client.console.ts";`,
    },
    {
      filename: at("infra/worker/registry.ts"),
      code: `import { kinds } from "../../domains/plataforma/work/kinds.ts";`,
    },
    { filename: at("infra/modules/registry.ts"), code: `import { pax } from "../../domains/pax/index.ts";` },
    { filename: at("domains/casos/views/caso.tsx"), code: `import { useRouter } from "next/navigation";` },
    { filename: at("domains/casos/queries.test.ts"), code: `import { read } from "../pessoas/queries.ts";` },
    { filename: at("infra/email.ts"), code: `import { ResendEmailSender } from "@onejur/email/providers/resend";` },
    { filename: WORKER_ENTRY, code: `import { ResendEmailSender } from "@onejur/email/providers/resend";` },
    { filename: at("domains/casos/work/handlers.ts"), code: `import type { ReactNode } from "react";` },
    {
      filename: at("infra/messages.ts"),
      code: `import casos from "../domains/casos/messages.pt-BR.json" with { type: "json" };`,
    },
  ],
  invalid: [
    {
      filename: at("domains/financeiro/commands.ts"),
      code: `import { plans } from "@onejur/billing";`,
      errors: [{ messageId: "moneyLine" }],
    },
    {
      filename: at("domains/financeiro/views/home.ts"),
      code: `import { billing } from "../../../infra/billing.ts";`,
      errors: [{ messageId: "moneyLine" }],
    },
    {
      filename: at("app/(app)/(casca)/financeiro/page.tsx"),
      code: `import { plans } from "@onejur/billing";`,
      errors: [{ messageId: "moneyLine" }],
    },
    {
      filename: at("domains/escritorio/commands.ts"),
      code: `import { billing } from "../../infra/billing.ts";\nimport { readBooks } from "../financeiro/index.ts";`,
      errors: [{ messageId: "moneyLine" }],
    },
    {
      filename: at("app/(app)/inicio/page.tsx"),
      code: `import { read } from "../../../infra/db.ts";`,
      errors: [{ messageId: "dbOnlyInSlices" }],
    },
    {
      filename: at("domains/casos/views/caso.tsx"),
      code: `import { read } from "../../../infra/db.ts";`,
      errors: [{ messageId: "dbOnlyInSlices" }],
    },
    {
      filename: at("domains/financeiro/queries.contas.helper.ts"),
      code: `import { read } from "../../infra/db.ts";`,
      errors: [{ messageId: "dbOnlyInSlices" }],
    },
    {
      filename: at("domains/casos/queries.ts"),
      code: `import { readPerson } from "../pessoas/queries.ts";`,
      errors: [{ messageId: "throughIndex" }],
    },
    {
      filename: at("app/api/marcas/route.ts"),
      code: `const q = await import("../../../domains/plataforma/queries.ts");`,
      errors: [{ messageId: "throughIndex" }],
    },
    {
      filename: at("app/(app)/inicio/page.tsx"),
      code: `import casos from "../../../domains/casos/messages.pt-BR.json" with { type: "json" };`,
      errors: [{ messageId: "throughIndex" }],
    },
    {
      filename: at("domains/casos/index.ts"),
      code: `export { pax } from "../pax/index.ts";`,
      errors: [{ messageId: "moduleThroughRegistry" }],
    },
    {
      filename: at("domains/casos/work/handlers.ts"),
      code: `import { revalidatePath } from "next/cache";`,
      errors: [{ messageId: "workerNoNext" }],
    },
    {
      filename: at("infra/worker/runtime.ts"),
      code: `import { useState } from "react";`,
      errors: [{ messageId: "workerNoNext" }],
    },
    {
      filename: WORKER_ENTRY,
      code: `import { headers } from "next/headers";`,
      errors: [{ messageId: "workerNoNext" }],
    },
    {
      filename: at("domains/casos/views/ilha.tsx"),
      code: `"use client";\nimport postgres from "postgres";`,
      errors: [{ messageId: "clientServerOnly" }],
    },
    {
      filename: at("app/api/aviso/route.ts"),
      code: `import { ResendEmailSender } from "@onejur/email/providers/resend";`,
      errors: [{ messageId: "providerOnlyInInfra" }],
    },
  ],
});
