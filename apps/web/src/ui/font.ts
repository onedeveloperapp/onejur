// The face of every root layout (docs/PLANO.md F0: "as faces dos tipos, carregadas em cada layout raiz"): Urbanist,
// the provisional type carried from ONE (rule 9), self-hosted by next/font, so no page asks Google for it.
import { Urbanist } from "next/font/google";

export const urbanist = Urbanist({ subsets: ["latin"], variable: "--font-urbanist", display: "swap" });

/** The classes of <html> in the three root layouts: the provisional palette and the face's variable. */
export const rootClass = `theme-blue ${urbanist.variable}`;
