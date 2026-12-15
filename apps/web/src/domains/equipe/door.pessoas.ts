// The door of the team's part "pessoas" (docs/PLANO.md F11; parity TR-059, TR-061 to TR-063, TR-065, TR-066): the
// people who work in the firm (the Time) and the payroll (the Folha), their reads and commands, their shapes and the
// words each of their islands is given on the server. Re-exported by index.ts.
export {
  admitPerson,
  closePayroll,
  registerExit,
  requestAdmissionReading,
  requestPayrollReading,
  savePayrollLine,
  savePerson,
} from "./commands.pessoas.ts";
export { readPayroll, readTeamFrame, readTime } from "./queries.pessoas.ts";
export {
  admissionReadingWords,
  bondOptions,
  bondWord,
  cpfMiddle,
  cpfWhole,
  dayWord,
  instantDay,
  payrollReadingWords,
  payWayWord,
  pessoasRefusal,
  pessoasRefusals,
} from "./views/pessoas-palavras.ts";
export { moneyOf as payrollMoney } from "./views/pessoas-dinheiro.ts";
export { TEAM_LIMITS } from "./views/pessoas-limites.ts";
export type {
  AdmitOutcome,
  CostCenter,
  PayrollLineRow,
  PayrollMissing,
  PayrollMonthRow,
  PayrollMonthState,
  TeamFrame,
  TimePerson,
} from "./views/pessoas-tipos.ts";
