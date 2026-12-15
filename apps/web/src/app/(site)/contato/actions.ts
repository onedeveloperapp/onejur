"use server";

// The contact sent (parity SP-002): the site domain's command, with the network the request came from (kept only as an
// HMAC there). The page stays static; only this action runs per visitor.
import { headers } from "next/headers";
import { sendContact } from "../../../domains/site/index.ts";

export async function contactAction(input: {
  name: string;
  email: string;
  message: string;
  website: string;
}): Promise<{ outcome: "sent" | "too_many" | "invalid" | "failed"; fields?: string[] }> {
  const forwarded = (await headers()).get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || null;
  return sendContact(input, ip);
}
