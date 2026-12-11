"use server";

// The light or the dark of the logged area on this device (parity ID-012): kept in a cookie the root layout reads, so
// the first drawing is already the one chosen.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { THEME_COOKIE, themeFrom } from "../../ui/theme.ts";

export async function switchThemeAction(): Promise<void> {
  const store = await cookies();
  const next = themeFrom(store.get(THEME_COOKIE)?.value) === "dark" ? "light" : "dark";
  store.set(THEME_COOKIE, next, {
    path: "/",
    maxAge: 365 * 24 * 3600,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  revalidatePath("/", "layout");
}
