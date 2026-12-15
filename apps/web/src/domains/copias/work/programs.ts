// The programs the copies' process runs beside it in its image (infra/copias/Dockerfile): pg_dump, pg_restore, initdb
// and pg_ctl of PostgreSQL 17, and age (docs/PLANO.md 4.8). Each is a stream in, a stream out and an exit; what one
// writes on its error stream is counted and never kept, since a message may carry a row's data. The seam tests stand
// fakes in their place.
import { spawn, type StdioOptions } from "node:child_process";
import path from "node:path";
import type { Readable, Writable } from "node:stream";

export interface Exit {
  code: number | null;
  /** Lines of the error stream that said "error" (pg_restore's refused statements); never their text. */
  errors: number;
}

export interface Running {
  stdin: Writable | null;
  stdout: Readable;
  exited: Promise<Exit>;
}

export interface RunOptions {
  /** Variables beyond PATH (the connection of pg_dump and pg_restore, never on the command line). */
  env?: Record<string, string>;
  /** Whether the program reads what is written to it. */
  input?: boolean;
}

export type Program = (args: readonly string[], options?: RunOptions) => Running;

export interface Programs {
  pg_dump: Program;
  pg_restore: Program;
  initdb: Program;
  pg_ctl: Program;
  age: Program;
}

/**
 * The real programs: PostgreSQL's from `pgBin` (the image's /usr/lib/postgresql/17/bin), age from the PATH. Only PATH,
 * HOME and the variables given reach them.
 */
export function realPrograms(pgBin: string): Programs {
  const run =
    (file: string): Program =>
    (args, options = {}) => {
      const stdio: StdioOptions = [options.input ? "pipe" : "ignore", "pipe", "pipe"];
      // Only these reach the program: never the process's own environment, which holds the copies' keys.
      const env: Record<string, string> = {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "/tmp",
        ...options.env,
      };
      const child = spawn(file, [...args], {
        env: env as unknown as NodeJS.ProcessEnv,
        stdio,
        windowsHide: true,
      });
      let errors = 0;
      let partial = "";
      child.stderr!.setEncoding("utf8");
      child.stderr!.on("data", (chunk: string) => {
        const lines = (partial + chunk).split("\n");
        partial = lines.pop() ?? "";
        errors += lines.filter((line) => /\berror\b/iu.test(line)).length;
      });
      const exited = new Promise<Exit>((resolve) => {
        child.on("error", () => resolve({ code: -1, errors: errors + 1 }));
        child.on("close", (code: number | null) => {
          if (/\berror\b/iu.test(partial)) errors += 1;
          resolve({ code, errors });
        });
      });
      return { stdin: child.stdin, stdout: child.stdout!, exited };
    };
  const pg = (name: string) => run(pgBin ? path.posix.join(pgBin, name) : name);
  return {
    pg_dump: pg("pg_dump"),
    pg_restore: pg("pg_restore"),
    initdb: pg("initdb"),
    pg_ctl: pg("pg_ctl"),
    age: run("age"),
  };
}

/**
 * The connection of a PostgreSQL address as libpq's variables, so the password never reaches a command line (a `ps`
 * shows it) nor a log. The address must name a host, a login and a database.
 */
export function libpqEnv(address: string): Record<string, string> {
  const url = new URL(address);
  if (!/^postgres(ql)?:$/u.test(url.protocol) || !url.hostname || !url.username)
    throw new Error("dump_address_invalid");
  const env: Record<string, string> = {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGDATABASE: decodeURIComponent(url.pathname.replace(/^\//u, "")) || "postgres",
    PGSSLMODE: url.searchParams.get("sslmode") ?? "require",
    PGCONNECT_TIMEOUT: "15",
    PGAPPNAME: "copias",
  };
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  return env;
}
