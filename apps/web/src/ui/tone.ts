// The hues a state takes (rule: hues go on icons, dots, bars and fills; the words keep the text colours, since no
// hue of the provisional palette reads at 4.5:1 as small text on the paper). Red is only risk and failure; what a
// person should look at or act on takes the attention accent (app-ux: "to look at or act on in accent-3").
export type Tone = "primary" | "warning" | "info" | "success" | "error" | "attention" | "neutral";

export const DOT: Record<Tone, string> = {
  primary: "bg-primary",
  warning: "bg-warning",
  info: "bg-info",
  success: "bg-success",
  error: "bg-error",
  attention: "bg-accent-3",
  neutral: "bg-grey-500",
};

/** The token each tone's hue is, for a drawing that takes it inline (a ring's stroke): the very hue of its DOT. */
export const HUE: Record<Tone, string> = {
  primary: "--primary",
  warning: "--warning",
  info: "--info",
  success: "--success",
  error: "--error",
  attention: "--accent-3",
  neutral: "--grey-500",
};

export const ICON: Record<Tone, string> = {
  primary: "text-primary",
  warning: "text-warning-dark",
  info: "text-info",
  success: "text-success",
  error: "text-error",
  attention: "text-accent-3",
  neutral: "text-text-muted",
};

export const TINT: Record<Tone, string> = {
  primary: "bg-primary-tint",
  warning: "bg-warning-tint",
  info: "bg-primary-tint",
  success: "bg-success-tint",
  error: "bg-error-tint",
  attention: "bg-grey-50",
  neutral: "bg-grey-50",
};
