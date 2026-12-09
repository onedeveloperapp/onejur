---
paths: ["apps/web/src/ui/**", "apps/web/src/domains/*/views/**", "apps/web/src/app/**"]
---

# Icon contract

- Icons are Phosphor, from its server-safe entry, imported by name where they are drawn and rendered on the server: a page ships no icon code to the browser unless an island draws it.
- A registry that maps names to icons exists only for the names that are data (a menu built from a table, an icon the operator types), and only on the server; a client component never imports it, since that would ship every icon.
- An icon that carries meaning has a label; a decorative one is hidden from assistive technology.
