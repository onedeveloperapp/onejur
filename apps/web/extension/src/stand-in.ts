/**
 * OneJur's stand-in court in a development build (`robot/stand-in-court.ts`, served by the app under
 * `/tribunal-substituto`): its pages take the place of a court's system, so a batch can be filed end to end on a
 * development machine with no request to a real court. A build for any other origin has no stand-in, and then only
 * the courts' own hosts count.
 */
import type { MappedScreen } from "../../src/domains/tribunais/robot/capture.ts";

/** The stand-in's address (`http://localhost:3201/tribunal-substituto`), or null where the build has none. */
export function standInBase(): URL | null {
  if (!__ONEJUR_STAND_IN__) return null;
  try {
    return new URL(__ONEJUR_STAND_IN__);
  } catch {
    return null;
  }
}

/** Whether an address is a page of the stand-in court. */
export function onStandIn(address: string | undefined): boolean {
  const base = standInBase();
  if (!base || !address) return false;
  try {
    const url = new URL(address);
    return (
      url.origin === base.origin && (url.pathname === base.pathname || url.pathname.startsWith(`${base.pathname}/`))
    );
  } catch {
    return false;
  }
}

/** Whether a frame the capture read is of the stand-in court (its capture names no system: the host is no court's). */
export function standInScreen(screen: Pick<MappedScreen, "host" | "path">): boolean {
  const base = standInBase();
  if (!base) return false;
  return (
    screen.host === base.host.toLowerCase() &&
    (screen.path === base.pathname || screen.path.startsWith(`${base.pathname}/`))
  );
}
