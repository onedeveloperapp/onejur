"use server";

// The acts of "Dados do escritório" (parity ID-021, ID-022): the address of a CEP, asked from OneJur's server, and the
// firm's name and office, each through the identity domain's command, which the database checks again.
import { revalidatePath } from "next/cache";
import {
  clearTestData,
  confirmFirmOffice,
  renameFirm,
  setFirmOffice,
} from "../../../../../domains/identidade/index.ts";
import { lookupAddress } from "../../../../../infra/address.ts";

export interface FoundAddress {
  street: string;
  district: string;
  city: string;
  uf: string;
}

/** The address of a CEP, or null: the form then keeps what was typed and says it was not found. */
export async function lookupCepAction(cep: string): Promise<FoundAddress | null> {
  if (typeof cep !== "string") return null;
  const found = await lookupAddress(cep).catch(() => null);
  if (!found) return null;
  return { street: found.street, district: found.district, city: found.city, uf: found.uf };
}

export interface OfficeState {
  code: string | null;
  done: boolean;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export async function saveOfficeAction(_previous: OfficeState, form: FormData): Promise<OfficeState> {
  const renamed = await renameFirm({ name: text(form, "name") });
  if (!renamed.ok) return { code: renamed.code === "invalid" ? "firm_name_invalid" : renamed.code, done: false };
  if (renamed.data.changed) revalidatePath("/", "layout");
  const office = await setFirmOffice({
    postalCode: text(form, "postalCode"),
    street: text(form, "street"),
    number: text(form, "number"),
    complement: text(form, "complement"),
    district: text(form, "district"),
    city: text(form, "city"),
    uf: text(form, "uf"),
    email: text(form, "email"),
    societyUf: text(form, "societyUf"),
    societyNumber: text(form, "societyNumber"),
    cnpj: text(form, "cnpj"),
    phone: text(form, "phone"),
  });
  if (!office.ok) {
    if (renamed.data.changed) revalidatePath("/settings/escritorio");
    return { code: office.code === "invalid" ? "office_invalid" : office.code, done: false };
  }
  revalidatePath("/settings/escritorio");
  return { code: null, done: true };
}

/** "Está certo": what OneJur read of the firm in its papers is confirmed as it stands. */
/** "Dados de teste": who decides for a test firm erases its work, the word typed; answers how many rows went. */
export async function clearTestDataAction(word: string): Promise<{ code: string | null; count: number }> {
  const cleared = await clearTestData({ word: typeof word === "string" ? word : "" });
  if (!cleared.ok) return { code: cleared.code === "invalid" ? "word_invalid" : cleared.code, count: 0 };
  revalidatePath("/settings/escritorio");
  const count = Object.values(cleared.data.counts).reduce((sum, n) => sum + Number(n), 0);
  return { code: null, count };
}

export async function confirmOfficeAction(): Promise<{ code: string | null }> {
  const confirmed = await confirmFirmOffice({});
  if (!confirmed.ok) return { code: confirmed.code };
  revalidatePath("/settings/escritorio");
  return { code: null };
}
