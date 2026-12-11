// Button and ButtonLink (docs/PLANO.md 4.6), as the approved canvas draws them (D2): 44 pixels high, the control's
// radius, the primary fill with a white label, the outline on the paper and the text button in the primary's words.
// Server components: a button that acts is placed by an island or a form, never made a client component itself.
import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { cn } from "./cn.ts";

export type ButtonVariant = "primary" | "outline" | "text";
export type ButtonSize = "md" | "sm";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary-fill text-text-contrast hover:bg-primary-dark hover:text-text-contrast",
  outline: "border border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 hover:text-text-primary",
  text: "bg-transparent text-primary hover:bg-primary-tint hover:text-primary-strong",
};

const SIZES: Record<ButtonSize, string> = {
  md: "h-11 px-5 text-base",
  sm: "h-10 px-4 text-sm",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap no-underline transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
