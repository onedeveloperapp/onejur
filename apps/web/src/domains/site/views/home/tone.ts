// The site's six hues (parity SP-015): the primary for the actions and the page's bold moment, the logo's cyan, and
// four accents that keep one family of the product in one hue across the page (the client's conversation in accent-2,
// the deadlines and hearings in accent-1, the courts and what OneJur follows in accent-4). A hue goes on an icon's disc,
// a dot, a bar or a fill; the words keep the text colours (rule 17). Class strings are whole so Tailwind sees them.
export type Hue = "primary" | "secondary" | "accent-1" | "accent-2" | "accent-3" | "accent-4";

export const HUE: Record<Hue, { text: string; soft: string; dot: string }> = {
  primary: { text: "text-primary", soft: "bg-primary/10", dot: "bg-primary" },
  secondary: { text: "text-secondary", soft: "bg-secondary/10", dot: "bg-secondary" },
  "accent-1": { text: "text-accent-1", soft: "bg-accent-1/10", dot: "bg-accent-1" },
  "accent-2": { text: "text-accent-2", soft: "bg-accent-2/10", dot: "bg-accent-2" },
  "accent-3": { text: "text-accent-3", soft: "bg-accent-3/10", dot: "bg-accent-3" },
  "accent-4": { text: "text-accent-4", soft: "bg-accent-4/10", dot: "bg-accent-4" },
};
