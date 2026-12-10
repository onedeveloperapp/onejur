// The hues a state takes (rule: hues go on icons, dots, bars and fills; the words keep the text colours, since no
// hue of the provisional palette reads at 4.5:1 as small text on the paper). Red is only risk and failure.
export type Tone = "primary" | "warning" | "info" | "success" | "error" | "neutral";

export const DOT: Record<Tone, string> = {
  primary: "bg-primary",
  warning: "bg-warning",
  info: "bg-info",
  success: "bg-success",
  error: "bg-error",
  neutral: "bg-grey-500",
};

export const ICON: Record<Tone, string> = {
  primary: "text-primary",
  warning: "text-warning-dark",
  info: "text-info",
  success: "text-success",
  error: "text-error",
  neutral: "text-text-muted",
};

export const TINT: Record<Tone, string> = {
  primary: "bg-primary-tint",
  warning: "bg-warning-tint",
  info: "bg-primary-tint",
  success: "bg-success-tint",
  error: "bg-error-tint",
  neutral: "bg-grey-50",
};
