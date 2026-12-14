/**
 * Runs in each frame of every page OneJur's own browser opens (added to its context before the page's own scripts,
 * bundled on its own for the worker): the same reading of a court's screen and the same actions as the lawyer's
 * extension (`capture.ts` and `act.ts`), the frame's text for the receipt, how long the
 * frame has been still, where the court's sign-in stands (`sign-in-page.ts`), and a mark on the one element a file is
 * attached to. It sends nothing anywhere: OneJur's browser calls these functions and reads their answers.
 */
import { TARGET_MARK } from "./browser-marks.ts";
import { signInState } from "./sign-in-page.ts";
import { act, type ActOp, frameText, targetIn, watchChanges } from "./act.ts";
import { captureScreen } from "./capture.ts";

const place = () => ({
  host: window.location.host,
  pathname: window.location.pathname,
  search: window.location.search,
});

// The frame is watched once its document exists: the script may run before it has an element.
let watched: { stillFor(): number } | null = document.documentElement ? watchChanges(document) : null;
document.addEventListener("DOMContentLoaded", () => {
  watched ??= watchChanges(document);
});

const exposed = globalThis as unknown as {
  __onejurCapture?: (rows?: boolean) => unknown;
  __onejurAct?: (op: ActOp) => boolean;
  __onejurText?: () => string;
  __onejurStill?: () => { ready: string; still: number };
  __onejurSignIn?: (marking?: boolean) => unknown;
  __onejurMark?: (selector: string, index: number, mark: string) => boolean;
};
exposed.__onejurCapture = (rows?: boolean) => captureScreen(document, place(), new Date(), { rows: rows === true });
exposed.__onejurAct = (op: ActOp) => act(document, op);
exposed.__onejurText = () => frameText(document);
exposed.__onejurStill = () => ({ ready: document.readyState, still: watched?.stillFor() ?? 0 });
exposed.__onejurSignIn = (marking?: boolean) => signInState(document, marking === true);
exposed.__onejurMark = (selector: string, index: number, mark: string) => {
  const element = targetIn(document, selector, index);
  if (!element) return false;
  element.setAttribute(TARGET_MARK, mark);
  return true;
};
