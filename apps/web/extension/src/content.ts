/**
 * Runs in each frame of the court's page (the hosts of `manifest.json`, and OneJur's stand-in court in a development
 * build): the structure of the screen for OneJur's robot (`robot/capture.ts`, with the actions of a table's rows, never
 * a value nor a person), an action on one element of this frame (`robot/act.ts`), the frame's text for the receipt, and
 * how long the frame has been still. The panel calls these through `chrome.scripting`; the content script itself sends
 * nothing anywhere. The names are the ones OneJur's own browser gives the same functions (`robot/page-script.ts`).
 */
import { act, type ActOp, frameText, watchChanges } from "../../src/domains/tribunais/robot/act.ts";
import { captureScreen } from "../../src/domains/tribunais/robot/capture.ts";

const place = () => ({
  host: window.location.host,
  pathname: window.location.pathname,
  search: window.location.search,
});

const watched = watchChanges(document);

const exposed = globalThis as unknown as {
  __onejurCapture?: (rows?: boolean) => unknown;
  __onejurAct?: (op: ActOp) => boolean;
  __onejurText?: () => string;
  __onejurStill?: () => { ready: string; still: number };
};
exposed.__onejurCapture = (rows?: boolean) => captureScreen(document, place(), new Date(), { rows: rows === true });
exposed.__onejurAct = (op: ActOp) => act(document, op);
exposed.__onejurText = () => frameText(document);
exposed.__onejurStill = () => ({ ready: document.readyState, still: watched.stillFor() });
