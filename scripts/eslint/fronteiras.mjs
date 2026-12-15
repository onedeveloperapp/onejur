/**
 * The boundaries of the tree as one rule of the lint (.claude/rules/web-boundaries.md; docs/PLANO.md 5.1), so a slice
 * cannot lean on another's insides and the worker never carries the app:
 *
 * - a domain, a page or a route imports another domain only through its `index.ts`, or a door of the browser
 *   (`client.ts`, or `client.<scope>.ts` for the islands of another group of pages): the islands and the pure helpers
 *   they run, so a page carries no island it does not draw, since Next ships to a route every client component its
 *   server graph reaches, through a barrel too; the worker's registry
 *   (`src/infra/worker/`) alone reaches a domain's `work/`, and the resolver of the catalogs
 *   (`src/infra/messages.ts`) alone reads a domain's `messages.pt-BR.json`;
 * - a module of a product area (`pax`) is reached only through the modules' registry, never by the core;
 * - the `db` module enters only a domain's `queries.ts` and `commands.ts` (or, in a domain big enough to split them,
 *   `queries.<part>.ts` and `commands.<part>.ts`, each of one part of it) and `src/infra/` (a type may be named anywhere);
 * - a provider of an adapter (`@onejur/<x>/providers/*`) is built only in `src/infra/` and the worker's entries;
 * - the worker's code (`work/`, `src/infra/worker/`, `apps/web/worker/`) never imports `next` or React;
 * - a client component ("use client") never imports `postgres` nor a `node:` module;
 * - the line of the money (FI-089, FI-A22), both ways: nothing of the books (`domains/financeiro/`, the pages under
 *   `financeiro/`) imports OneJur's own billing (`@onejur/billing`, `src/infra/billing.ts`), and no file that imports
 *   the billing imports the books.
 * Tests are exempt from the first four: they reach what they prove.
 */
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../apps/web");
const SRC = path.join(WEB, "src");
const MODULES = new Set(["pax"]);
const MODULES_REGISTRY = "infra/modules/registry.ts";

const posix = (p) => p.split(path.sep).join("/");
const under = (root, file) => {
  const rel = posix(path.relative(root, file));
  return rel.startsWith("..") || path.isAbsolute(rel) ? null : rel;
};
const domainOf = (rel) => /^domains\/([^/]+)\//u.exec(rel ?? "")?.[1] ?? null;

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      throughIndex:
        "Another domain is imported only through its index.ts, or a client.ts door for an island ({{target}}).",
      moduleThroughRegistry: "A module ({{module}}) is reached only through src/{{registry}}, never by the core.",
      dbOnlyInSlices:
        "The db module enters only a domain's queries.ts or commands.ts (or queries.<part>.ts, commands.<part>.ts), or src/infra/.",
      providerOnlyInInfra:
        "An adapter's provider is built only in src/infra/ or the worker's entries: use the adapter's interface.",
      workerNoNext: "The worker's code never imports next or React: it is bundled apart by esbuild.",
      clientServerOnly: "A client component never imports postgres nor a node: module.",
      moneyLine:
        "The line of the money: the books (domains/financeiro) never import OneJur's billing, and the billing never imports the books.",
    },
  },
  create(context) {
    const file = context.filename;
    const fromSrc = under(SRC, file);
    const fromWeb = under(WEB, file);
    if (fromWeb === null) return {};
    const isTest = /\.test\.tsx?$/u.test(file);
    const isClient = /^\s*(["'])use client\1/u.test(context.sourceCode.text);
    const isWorkerCode =
      /^domains\/[^/]+\/work\//u.test(fromSrc ?? "") ||
      /^infra\/worker\//u.test(fromSrc ?? "") ||
      /^worker\//u.test(fromWeb);
    const fromDomain = domainOf(fromSrc);
    const isBooks = fromDomain === "financeiro" || /(?:^|\/)financeiro\//u.test(fromSrc ?? "");
    let billingNode = null;
    let booksNode = null;

    function check(node, spec, typeOnly) {
      if (typeof spec !== "string") return;
      const report = (messageId, data) => context.report({ node, messageId, data });
      if (isWorkerCode && !typeOnly && /^(?:next|react|react-dom)(?:\/|$)/u.test(spec)) return report("workerNoNext");
      if (isClient && !typeOnly && (spec === "postgres" || spec.startsWith("node:"))) return report("clientServerOnly");
      const target0 = spec.startsWith(".") ? under(SRC, path.resolve(path.dirname(file), spec)) : null;
      const toBilling = /^@onejur\/billing(?:\/|$)/u.test(spec) || target0 === "infra/billing.ts";
      const toBooks = domainOf(target0) === "financeiro";
      if (toBilling && isBooks) return report("moneyLine");
      if (toBilling) billingNode ??= node;
      if (toBooks) booksNode ??= node;
      if (isTest) return;
      if (
        /^@onejur\/[^/]+\/providers\//u.test(spec) &&
        !/^infra\//u.test(fromSrc ?? "") &&
        !/^worker\//u.test(fromWeb)
      ) {
        return report("providerOnlyInInfra");
      }
      if (!spec.startsWith(".")) return;
      const target = under(SRC, path.resolve(path.dirname(file), spec));
      if (target === null) return;
      if (target === "infra/db.ts" && !typeOnly) {
        const allowed =
          /^domains\/[^/]+\/(?:queries|commands)(?:\.[a-z]+)?\.ts$/u.test(fromSrc ?? "") ||
          /^infra\//u.test(fromSrc ?? "");
        if (!allowed) return report("dbOnlyInSlices");
      }
      const toDomain = domainOf(target);
      if (!toDomain || toDomain === fromDomain) return;
      if (MODULES.has(toDomain) && fromSrc !== MODULES_REGISTRY) {
        return report("moduleThroughRegistry", { module: toDomain, registry: MODULES_REGISTRY });
      }
      if (/^infra\/worker\//u.test(fromSrc ?? "") && /^domains\/[^/]+\/work\//u.test(target)) return;
      if (fromSrc === "infra/messages.ts" && /^domains\/[^/]+\/messages\.pt-BR\.json$/u.test(target)) return;
      if (!/^domains\/[^/]+\/(?:index\.tsx?|client(?:\.[a-z]+)?\.ts)$/u.test(target))
        report("throughIndex", { target });
    }

    return {
      "Program:exit": () => {
        if (billingNode && booksNode) context.report({ node: booksNode, messageId: "moneyLine" });
      },
      ImportDeclaration: (node) => check(node, node.source.value, node.importKind === "type"),
      ExportNamedDeclaration: (node) => node.source && check(node, node.source.value, node.exportKind === "type"),
      ExportAllDeclaration: (node) => check(node, node.source.value, node.exportKind === "type"),
      ImportExpression: (node) => node.source.type === "Literal" && check(node, node.source.value, false),
    };
  },
};

export default { meta: { name: "onejur" }, rules: { fronteiras: rule } };
