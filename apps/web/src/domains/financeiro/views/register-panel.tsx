"use client";

// A registration of the books' settings opened in the side panel (the review of 2026-12-17, financeiro-15; the product
// rule "every registration opens in a panel at the side of the page"): the card keeps only the line of what is in force
// and the button that opens the panel ("Editar", "Nova categoria"); the panel holds the form, and once the form says it
// saved, the panel closes and the outcome is said beside the button that opened it, where the person acted. Closing
// without saving goes through the kit's panel, which asks before dropping what was typed.
import { createContext, useContext, useState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";

const PanelSaved = createContext<((said: string) => void) | null>(null);

/** Inside a RegisterPanel, what a form calls once it saved: the panel closes and says it. Null outside one. */
export function usePanelSaved(): ((said: string) => void) | null {
  return useContext(PanelSaved);
}

export function RegisterPanel({
  label,
  title,
  closeLabel,
  closeIcon,
  icon,
  variant = "text",
  wide = false,
  children,
}: {
  /** The button's words ("Editar", "Nova categoria"). */
  label: string;
  /** The panel's title. */
  title: string;
  closeLabel: string;
  closeIcon: ReactNode;
  /** An icon before the button's words (the plus of a "Novo"). */
  icon?: ReactNode;
  variant?: ButtonVariant;
  wide?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <>
      <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          variant={variant}
          size="sm"
          onClick={() => {
            setSaid(null);
            setOpen(true);
          }}
        >
          {icon}
          {label}
        </Button>
        {said ? (
          <span role="status" className="text-text-muted text-sm">
            {said}
          </span>
        ) : null}
      </span>
      {open ? (
        <Drawer title={title} closeLabel={closeLabel} closeIcon={closeIcon} onClose={() => setOpen(false)} wide={wide}>
          <PanelSaved.Provider
            value={(text) => {
              setSaid(text);
              setOpen(false);
            }}
          >
            {children}
          </PanelSaved.Provider>
        </Drawer>
      ) : null}
    </>
  );
}
