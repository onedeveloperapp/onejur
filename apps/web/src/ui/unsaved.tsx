"use client";

// Nothing typed is lost (the product rule; app-ux.md, "every panel closes through useUnsavedGuard"): the one guard of
// the kit's Drawer and Dialog, never a copy per screen. Once a field of the panel was changed, closing it by the X,
// Escape or the backdrop asks first, at its foot, "keep writing" or "leave without saving". A form of a side panel sent
// is its own saving, so what it held is no longer unsaved; a dialog's act closes the dialog itself when it is done. The
// kit's words reach its islands once, from the root layout of the logged area (KitWordsProvider): a panel with no field
// asks nothing, and one with a question of its own turns this one off with `unsaved={false}`.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { Button } from "./button.tsx";

/** The words of the question a panel asks before closing on what was typed and not saved. */
export interface UnsavedWords {
  said: string;
  keep: string;
  leave: string;
}

/** The kit's own words its islands say, given by the server once. */
export interface KitWords {
  unsaved: UnsavedWords;
  /** The one button of an act's outcome. */
  understood: string;
  /** The way out of waiting for a reading of OneJur's. */
  stopWaiting: string;
}

const Words = createContext<KitWords | null>(null);

export function KitWordsProvider({ words, children }: { words: KitWords; children: ReactNode }) {
  return <Words.Provider value={words}>{children}</Words.Provider>;
}

/** The kit's words, or null outside the logged area. */
export function useKitWords(): KitWords | null {
  return useContext(Words);
}

/**
 * What a piece inside a panel may ask of it: to close through the guard (a "Cancelar" of its own), and to count as
 * unsaved what code filled in (fields OneJur read from a document), which no typing would have marked.
 */
export interface PanelControl {
  close: () => void;
  markUnsaved: () => void;
}

const Panel = createContext<PanelControl | null>(null);

/** Given by the kit's Drawer and Dialog to what they hold. */
export const PanelProvider = Panel.Provider;

/** The panel this piece is in, or null outside one. */
export function usePanel(): PanelControl | null {
  return useContext(Panel);
}

/**
 * Placed inside a panel, counts as unsaved what the form's own comparison says changed (`when`): a change made by a
 * button (a stage added, a filter chosen), which no typing marks for the guard.
 */
export function UnsavedWhen({ when }: { when: boolean }) {
  const panel = useContext(Panel);
  useEffect(() => {
    if (when) panel?.markUnsaved();
  }, [when, panel]);
  return null;
}

/** Whether an event came from a field a person types or picks in, a file aside (a file is sent at once). */
function typedIn(event: SyntheticEvent): boolean {
  const target = event.target;
  if (target instanceof HTMLInputElement) return target.type !== "file" && target.type !== "hidden";
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}

/**
 * The guard of one panel. `given` are the panel's own words, `false` turns it off, and with neither it takes the kit's.
 * `saveOnSubmit`: a form sent inside counts as saved (a side panel); a dialog leaves it off, since its act closes it.
 */
export function useUnsavedGuard(given: UnsavedWords | false | undefined, saveOnSubmit: boolean) {
  const kit = useKitWords();
  const words = given === false ? null : (given ?? kit?.unsaved ?? null);
  const typed = useRef(false);
  const [asking, setAsking] = useState(false);
  const changed = (event: SyntheticEvent) => {
    if (typedIn(event)) typed.current = true;
  };
  const keep = useCallback(() => setAsking(false), []);
  const mark = useCallback(() => {
    typed.current = true;
  }, []);
  const reset = useCallback(() => {
    typed.current = false;
    setAsking(false);
  }, []);
  return {
    words,
    asking,
    /** The handlers for the dialog element that holds the panel. */
    watch: {
      onInput: changed,
      onChange: changed,
      onSubmit: () => {
        if (saveOnSubmit) typed.current = false;
      },
    },
    /** Leaves at once when nothing typed is at stake, else asks first. */
    request(leave: () => void) {
      if (words && typed.current) setAsking(true);
      else leave();
    },
    keep,
    /** What code filled in counts as typed. */
    mark,
    /** A panel opened again starts with nothing typed. */
    reset,
  };
}

/** The question itself, at the panel's foot in place of its buttons. */
export function UnsavedQuestion({
  words,
  onKeep,
  onLeave,
}: {
  words: UnsavedWords;
  onKeep: () => void;
  onLeave: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col gap-3">
      <p className="text-text-primary text-sm font-semibold">{words.said}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" size="sm" onClick={onKeep} autoFocus>
          {words.keep}
        </Button>
        <Button variant="text" size="sm" onClick={onLeave}>
          {words.leave}
        </Button>
      </div>
    </div>
  );
}
