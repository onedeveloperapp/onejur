---
paths: ["packages/design-tokens/**", "apps/web/src/ui/**", "apps/web/src/style/**"]
---

# Design tokens

- `packages/design-tokens/css/*.css` is the source of truth for visual identity, with today's values carried from the old ONE unchanged (rule 13). The TypeScript mirror is GENERATED: never edit it by hand, regenerate it with the tokens' script and commit it with the CSS change, holding only what the code uses.
- Color values are bare HSL triplets (`191 100% 46%`), consumed via `hsl(var(--token))` in CSS and in Tailwind's theme. Keep this format; do not introduce hex or rgb.
- Every color token exists in light and dark pairs (`:root`/`.dark` in common, `.theme-x`/`.theme-x.dark` in theme files).
- The kit in `apps/web/src/ui/` reads the tokens and never redefines them (`--primary`, `--grey-*` and the rest come from `@onejuri/design-tokens`).
