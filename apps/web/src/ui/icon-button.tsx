// A button that is only an icon (docs/PLANO.md 4.6): 44 pixels square, with the label a reader hears, since the icon
// says nothing to them. Whatever rides on it (a count) goes in as a child.
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  label: string;
  children: ReactNode;
}

export function IconButton({ label, className, type = "button", children, ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
