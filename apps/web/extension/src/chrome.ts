/**
 * The part of Chrome's extension API this extension uses, typed here instead of a dependency: the extension's own
 * tsconfig checks these files, and nothing of it reaches the app (`chrome` is read from the extension's own global).
 */

export type ChromeTab = { id?: number; url?: string; title?: string; active?: boolean; windowId?: number };

export type ChromeApi = {
  storage: {
    local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(key: string): Promise<void>;
    };
  };
  tabs: {
    query(filter: { active?: boolean; currentWindow?: boolean; url?: string }): Promise<ChromeTab[]>;
  };
  scripting: {
    executeScript<Args extends unknown[]>(injection: {
      target: { tabId: number; allFrames?: boolean; frameIds?: number[] };
      func: (...args: Args) => unknown;
      args?: Args;
    }): Promise<{ frameId: number; result?: unknown }[]>;
  };
  sidePanel?: {
    setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
  };
};

export const chromeApi = (): ChromeApi => (globalThis as unknown as { chrome: ChromeApi }).chrome;
