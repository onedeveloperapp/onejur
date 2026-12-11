"use server";

// The person's own data (parity ID-A13): the file they take away, as text for the browser to save, and the request to
// delete the account, asked or given up.
import { revalidatePath } from "next/cache";
import { askMyDeletion, exportMyData, withdrawMyDeletion } from "../../domains/identidade/index.ts";

function again() {
  revalidatePath("/settings/seus-dados");
  revalidatePath("/comecar/seus-dados");
}

export async function exportMyDataAction(): Promise<{ code: string | null; file: string | null }> {
  const done = await exportMyData({});
  if (!done.ok) return { code: done.code, file: null };
  return { code: null, file: JSON.stringify(done.data.data, null, 2) };
}

export async function askMyDeletionAction(_value?: string, note?: string): Promise<{ code: string | null }> {
  const done = await askMyDeletion({ note: note ?? "" });
  if (!done.ok) return { code: done.code };
  again();
  return { code: null };
}

export async function withdrawMyDeletionAction(): Promise<{ code: string | null }> {
  const done = await withdrawMyDeletion({});
  if (!done.ok) return { code: done.code };
  again();
  return { code: null };
}
