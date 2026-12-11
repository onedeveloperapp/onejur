// The two drawings of the logged area (parity ID-012): the identity's tokens have a light and a dark block, and the
// person chooses, on each device; never the system's preference, as the stylesheet says.
export const THEME_COOKIE = "tema";

export function themeFrom(value: string | undefined): "light" | "dark" {
  return value === "dark" ? "dark" : "light";
}
