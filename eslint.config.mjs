// The lint (docs/PLANO.md F0): with no type program (the types are the native tsc's, in checar), the boundaries of
// the tree (scripts/eslint/fronteiras.mjs), React's hooks and Next's rules on the app, and the packages a licence or
// a vendor's SDK would bring in refused where they do not belong.
import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import onejuri from "./scripts/eslint/fronteiras.mjs";

const RESTRICTED = {
  patterns: [
    {
      group: ["@mui/*", "@mui/**"],
      message: "No component that needs a paid licence (rule 20): the kit is Base UI, Radix and the project's own.",
    },
    {
      group: ["ag-grid-enterprise", "@ag-grid-enterprise/*", "handsontable", "@tiptap-pro/*"],
      message: "A package that needs a licence key is refused (rule 20).",
    },
  ],
};

/** In the app, a vendor is reached only through its adapter; the adapters in packages/ are where its SDK may live. */
const RESTRICTED_IN_APP = {
  patterns: [
    ...RESTRICTED.patterns,
    {
      regex: "^(?:resend|@anthropic-ai/sdk|openai|@google/genai|asaas)(?:/.*)?$",
      message: "A vendor is reached only through its adapter in packages/ (rule 3).",
    },
  ],
};

export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "**/.next/",
    "**/dist/",
    ".cache/",
    "docs/",
    "**/next-env.d.ts",
    "packages/design-tokens/src/tokens.generated.ts",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "no-restricted-imports": ["error", RESTRICTED],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    settings: { next: { rootDir: "apps/web" } },
    rules: { "no-restricted-imports": ["error", RESTRICTED_IN_APP] },
    extends: [reactHooks.configs.flat["recommended-latest"], next.configs["core-web-vitals"]],
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}", "apps/web/worker/**/*.ts"],
    plugins: { onejuri },
    rules: { "onejuri/fronteiras": "error" },
  },
]);
