// The limits of what a person types in the Time and the payroll, declared once (parity TR-A08: the form, the action and
// the column say the same number): the zod schemas of commands.pessoas.ts, the forms' maxLength and the checks of
// migration 0132 (held together by pessoas-limites.test.ts).
export const TEAM_LIMITS = {
  /** A person's name: 2 to 120 letters. */
  name: 120,
  /** The role's title: 2 to 80. */
  jobTitle: 80,
  /** The reason of an exit: 3 to 300. */
  reason: 300,
  /** An e-mail address. */
  email: 254,
  /** A value of a line of the payroll, in cents: one million reais. */
  cents: 100_000_000,
} as const;
