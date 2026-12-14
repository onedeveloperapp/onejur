/**
 * The extension's background: the toolbar's button opens the panel beside the court's screen, where OneJur files the
 * batch (`panel.ts`). Nothing else runs here: the background lookups of a filing that may be at the court (the old
 * extension's version 0.6) were not ported, and the panel holds the whole run, so closing it stops the batch.
 */
import { chromeApi } from "./chrome.ts";

chromeApi()
  .sidePanel?.setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => undefined);
