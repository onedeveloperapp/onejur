// The files of a package signed with the lawyer's cloud signature (parity TB-076; custody 1): the custody opened for the
// very files the worker declares (their SHA-256), each file's CMS prepared around the lawyer's certificate, the digests
// signed by the PSC in one call, each .p7s assembled, stored and measured, and what came of the use kept on record.
// The certificate, its key and the factors never pass through OneJur; nothing of the token reaches a log.
import { attachedCmsPrepared } from "./cms.ts";
import { measureFile } from "@onejur/documents/measure";
import { PscError } from "@onejur/psc/types";
import type { TransactionSql } from "postgres";
import { workerCustody } from "../../../infra/custody.ts";
import { pscProvider, type PscRow } from "../../../infra/psc.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface SignTarget extends PscRow {
  org_id: string;
  signer: string;
  connection: string;
  files: { position: number; name: string; bucket: string; path: string; sha256: string }[];
}

type Measure = Awaited<ReturnType<typeof measureFile>>;

export const signHandler: Handler = async ({ job, sql, signal, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: SignTarget | null }[]>`select worker.package_sign_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t || t.files.length === 0) return;
  const done =
    (items: unknown[], measured: { file: string; m: Measure }[], failure: string | null) =>
    async (tx: TransactionSql) => {
      for (const { file, m } of measured) {
        await tx`select worker.file_measured(${file}::uuid, ${m.sha256}, ${m.bytes}, ${m.detectedMime}, ${m.pages})`;
      }
      const [saved] = await tx<{ s: string }[]>`
        select worker.package_signed(${id}::uuid, ${tx.json(items as never)}::jsonb, ${t.signer}::uuid, ${failure}) as s`;
      log("package_signed", { package: id, outcome: saved?.s, files: items.length, failure });
    };
  const psc = await pscProvider(t, await firmSimulated(sql, t.org_id));
  if (!psc) return done([], [], "psc_unavailable");
  const place = { orgId: t.org_id, connectionId: t.connection };
  const custody = workerCustody(sql);
  const opened = await custody.openCloudSignature(place, {
    purpose: "filing.package",
    subjectId: id,
    documents: t.files.map((f) => f.sha256),
  });
  if (opened.kind !== "opened") return done([], [], opened.code);
  const token = opened.payload.access_token ?? "";
  try {
    const certificates = await psc.provider.certificates(token);
    const certificate = certificates.find((c) => c.alias === opened.payload.alias) ?? certificates[0];
    if (!certificate) {
      await custody.finish(place, opened.useId, { ok: false, errorCode: "certificate_missing" });
      return done([], [], "certificate_missing");
    }
    const prepared = [];
    for (const file of t.files) {
      const read = await objectReader(file.bucket).read(file.path, signal);
      if (!read.ok) throw storeFailure(read.code);
      prepared.push({ file, cms: attachedCmsPrepared(read.bytes, certificate.pem) });
    }
    const signed = await psc.provider.sign({
      token,
      hashes: prepared.map((p) => ({ id: String(p.file.position), hash: p.cms.digest })),
      format: "RAW",
      certificateAlias: certificate.alias,
    });
    const items: unknown[] = [];
    const measured: { file: string; m: Measure }[] = [];
    for (const p of prepared) {
      const signature = signed.signatures.find((s) => s.id === String(p.file.position));
      if (!signature) continue;
      const p7s = p.cms.assemble(signature.value);
      const name = `${p.file.name}.p7s`;
      const [spot] = await sql<{ file_id: string; path: string }[]>`
        select * from worker.package_sign_reserve(${id}::uuid, ${p7s.byteLength}, ${name})`;
      if (!spot) break;
      const wrote = await objectReader().write(spot.path, p7s, "application/pkcs7-mime", signal);
      if (!wrote.ok) throw storeFailure(wrote.code);
      measured.push({ file: spot.file_id, m: await measureFile(p7s) });
      items.push({ position: p.file.position, file_id: spot.file_id, serial: opened.payload.serial ?? "" });
    }
    await custody.finish(place, opened.useId, { ok: true, count: items.length });
    return done(items, measured, null);
  } catch (error) {
    if (!(error instanceof PscError)) throw error;
    await custody.finish(place, opened.useId, { ok: false, errorCode: `psc_${error.code}` });
    // A token the PSC no longer takes, or a refusal of the authorization, ends the custody: the lawyer authorizes again.
    if (error.code === "expired" || error.code === "token_used" || error.code === "denied") {
      await custody.end(place, "psc_refused");
    }
    return done([], [], `psc_${error.code}`);
  }
};
