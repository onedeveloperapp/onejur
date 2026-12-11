// The development stand-ins (docs/PLANO.md section 2): a variable set to "1" (AI_FAKE_PROVIDER, WHATSAPP_SIMULATOR,
// CALENDAR_FAKE and the others) puts a vendor's stand-in where the vendor stands, and production never honours one,
// whatever its environment says. Production is the Vercel deployment of production, or the worker of the production
// environment on the VPS (DEPLOY_ENV=prod in its compose file).
export function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.DEPLOY_ENV === "prod";
}

/** Whether the stand-in named by `variable` stands here. */
export function standIn(variable: string): boolean {
  return !isProduction() && process.env[variable]?.trim() === "1";
}
