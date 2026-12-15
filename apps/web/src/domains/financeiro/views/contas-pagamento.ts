// How the firm's client pays it (docs/PLANO.md F10; FI-034; ONE's lib/finance/payment-info.ts, carried as it was):
// the Pix key the firm already uses, of its kind, the name the bank shows and a link of payment. What the reminder of
// payment writes; nothing of it moves money, and OneJur never makes one. Pure: the card and the worker read the same.
export const PIX_KINDS = ["cnpj", "cpf", "email", "phone", "random"] as const;
export type PixKind = (typeof PIX_KINDS)[number];
export const isPixKind = (value: unknown): value is PixKind => (PIX_KINDS as readonly unknown[]).includes(value);

export interface FirmPaymentInfo {
  pixKind: PixKind | null;
  pixKey: string | null;
  beneficiary: string | null;
  link: string | null;
}

/** A Pix key as a person reads it: a CNPJ and a CPF with their dots, a phone with its country, the rest as kept. */
export function pixKeyWords(kind: PixKind | null, key: string | null): string | null {
  if (!key) return null;
  if (kind === "cnpj" && /^\d{14}$/u.test(key)) {
    return key.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/u, "$1.$2.$3/$4-$5");
  }
  if (kind === "cpf" && /^\d{11}$/u.test(key)) return key.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/u, "$1.$2.$3-$4");
  return key;
}
