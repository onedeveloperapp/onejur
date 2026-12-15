// What the nightly dump carries and what it never does, with the reason for each (docs/PLANO.md 4.8; parity PL-018,
// D46), the idea of the old NEVER_BACKED_UP list: every table of OneJur's own schemas is copied, so a table added later
// is in the copy without anybody remembering this file, except the data named below; of the `auth` schema only the
// logins and their identities, never a second factor's seed, a session or a refresh token; and the schemas Supabase
// keeps for itself stay out whole. plan.costura.test.ts fails when the catalog has a table this file does not place.
// Pure: the copies' process reads the catalog and asks this file for pg_dump's arguments.

/** OneJur's schemas that hold tables (scripts/db/lib.mjs TABLE_SCHEMAS; a test holds the two lists equal). */
export const TABLE_SCHEMAS = [
  "core",
  "billing",
  "custody",
  "cases",
  "docs",
  "lawsuits",
  "filing",
  "msg",
  "work",
  "fin",
  "mkt",
  "site",
  "pub",
  "ai",
  "ref",
  "ops",
  "pax",
  "analytics",
  "test",
] as const;

/** OneJur's schemas of functions: no table, copied whole (the restore needs them). */
export const FUNCTION_SCHEMAS = ["api", "admin", "worker", "private", "live", "public"] as const;

/** The schemas Supabase keeps for itself, or a test database's, left out whole, structure and data. */
export const SCHEMAS_LEFT_OUT: Readonly<Record<string, string>> = {
  storage:
    "O catálogo dos arquivos do Supabase: os arquivos vão pela cópia dos arquivos, e um projeto novo escreve o seu ao recebê-los de novo.",
  realtime: "O Realtime do Supabase: um projeto novo traz o seu; a política do canal volta com as migrações.",
  _realtime: "O estado interno do Realtime do Supabase.",
  extensions: "Os objetos das extensões: um projeto novo traz os seus, e o ensaio instala as duas que o OneJur usa.",
  graphql: "A API GraphQL do Supabase, que o OneJur não usa.",
  graphql_public: "A API GraphQL do Supabase, que o OneJur não usa.",
  pgbouncer: "O pooler do Supabase.",
  pgsodium: "As chaves do Supabase.",
  pgsodium_masks: "As chaves do Supabase.",
  vault: "O cofre do Supabase, que o OneJur não usa: nenhum segredo sai numa cópia.",
  net: "As chamadas HTTP do Supabase.",
  cron: "O agendador do Supabase, que o OneJur não usa.",
  supabase_functions: "Os ganchos do Supabase.",
  supabase_migrations: "O registro de migrações do painel do Supabase; o do OneJur está em ops.schema_migrations.",
  _analytics: "Os registros internos do Supabase.",
  tests: "Os dados inventados dos testes, que só um banco de teste tem.",
};

/** Of the `auth` schema, the only tables whose rows the dump carries: the logins and their identities. */
export const AUTH_KEPT = ["users", "identities"] as const;

/**
 * Of the `auth` schema, the data that never leaves Supabase (docs/PLANO.md 4.8; D46), each named even where the
 * project does not have it yet: after a restore by this copy each person enrolls the factor and signs in again.
 */
export const AUTH_NEVER: Readonly<Record<string, string>> = {
  mfa_factors: "A semente do segundo fator de cada pessoa.",
  mfa_challenges: "Os desafios do segundo fator.",
  mfa_amr_claims: "Como cada sessão entrou, com o fator.",
  sessions: "As sessões abertas.",
  refresh_tokens: "Os tokens de renovação das sessões.",
  one_time_tokens: "Os códigos de uso único dos e-mails de entrada.",
  flow_state: "O estado das entradas em andamento.",
};

/** Any other table of `auth`: Supabase's own record of its sign-in service, which a new project makes again. */
export const AUTH_OTHER = "Registro do próprio serviço de entrada do Supabase, que um projeto novo refaz.";

/**
 * Tables of OneJur's own schemas whose rows the dump leaves out (pg_dump --exclude-table-data, the structure kept so
 * the restore stands whole). A pattern with `*` takes every table of its schema.
 */
export const DATA_LEFT_OUT: Readonly<Record<string, string>> = {
  "custody.*":
    "O cofre: os tokens dos fornecedores e as duas custódias, selados com chaves que nunca entram no banco. Nenhuma cópia do OneJur o leva (CLAUDE.md; D46); a cópia gerenciada do Supabase Pro o leva selado.",
  "ops.read_cache": "Um cache, que as leituras refazem.",
};

export type Placement = { copied: true } | { copied: false; whole: boolean; reason: string };

const matches = (pattern: string, table: string): boolean =>
  pattern.endsWith(".*") ? table.startsWith(pattern.slice(0, -1)) : pattern === table;

/**
 * Where a table of the catalog stands in the dump: copied with its rows, its rows left out (`whole: false`), or left
 * out with its schema (`whole: true`). Null for a table this file cannot place: a schema nobody declared.
 */
export function placementOf(schema: string, table: string): Placement | null {
  const name = `${schema}.${table}`;
  const left = SCHEMAS_LEFT_OUT[schema];
  if (left) return { copied: false, whole: true, reason: left };
  if (schema === "auth") {
    if ((AUTH_KEPT as readonly string[]).includes(table)) return { copied: true };
    return { copied: false, whole: false, reason: AUTH_NEVER[table] ?? AUTH_OTHER };
  }
  if ((TABLE_SCHEMAS as readonly string[]).includes(schema)) {
    const pattern = Object.keys(DATA_LEFT_OUT).find((p) => matches(p, name));
    return pattern ? { copied: false, whole: false, reason: DATA_LEFT_OUT[pattern]! } : { copied: true };
  }
  return null;
}

/** A table name pg_dump takes as a pattern: lowercase letters, digits and underscores only. */
const plainName = (name: string): boolean => /^[a-z_][a-z0-9_]*\.([a-z_][a-z0-9_]*|\*)$/u.test(name);

/**
 * pg_dump's arguments for the night (the connection goes by the environment, never on the command line): the custom
 * format, a wait for locks that gives up, the schemas Supabase keeps left out, and the rows of the vault, the cache and
 * every table of `auth` but the logins and their identities left out. `authTables` is what the catalog has in `auth`
 * now; the tables of AUTH_NEVER are named even where it has none yet.
 */
export function dumpArguments(authTables: readonly string[]): string[] {
  const left = new Set<string>();
  for (const table of [...Object.keys(AUTH_NEVER), ...authTables]) {
    if (!(AUTH_KEPT as readonly string[]).includes(table)) left.add(`auth.${table}`);
  }
  for (const pattern of Object.keys(DATA_LEFT_OUT)) left.add(pattern);
  const names = [...left].filter(plainName).sort();
  return [
    "--format=custom",
    "--no-password",
    "--lock-wait-timeout=60000",
    ...Object.keys(SCHEMAS_LEFT_OUT)
      .sort()
      .map((schema) => `--exclude-schema=${schema}`),
    ...names.map((name) => `--exclude-table-data=${name}`),
  ];
}

/** The tables of OneJur's schemas whose rows the dump carries, of those the catalog listed: what the drill checks. */
export function copiedTables(tables: readonly { schema: string; table: string }[]): string[] {
  return tables
    .filter(
      ({ schema, table }) =>
        (TABLE_SCHEMAS as readonly string[]).includes(schema) && placementOf(schema, table)?.copied,
    )
    .map(({ schema, table }) => `${schema}.${table}`)
    .sort();
}
