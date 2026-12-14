// A file's attached CMS up to its signature (parity TB-076): the digest the PSC signs and how the .p7s is assembled
// around the RAW signature it returns (@onejur/documents/cms).
import { prepareAttachedCms, type PreparedCms } from "@onejur/documents/cms";

export function attachedCmsPrepared(content: Uint8Array, certificatePem: string): PreparedCms {
  return prepareAttachedCms({ content, certificatePem });
}
