"use server";

// Founding the firm of the operator's invitation, or joining a firm (parity ID-015; D3, D5).
import { redirect } from "next/navigation";
import { acceptInvitation, foundFirm } from "../../../domains/identidade/index.ts";

export async function foundAction(
  invitation: string,
  _previous: { code: string | null },
  form: FormData,
): Promise<{ code: string | null }> {
  const result = await foundFirm({ invitation, name: form.get("name"), function: form.get("function") });
  if (!result.ok)
    return {
      code:
        result.code === "invalid" ? (result.fields?.function ? "function_required" : "firm_name_invalid") : result.code,
    };
  redirect("/inicio");
}

export async function joinAction(
  invitation: string,
  _previous: { code: string | null },
): Promise<{ code: string | null }> {
  const result = await acceptInvitation({ invitation });
  if (!result.ok) return { code: result.code };
  redirect("/inicio");
}
