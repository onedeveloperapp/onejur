// The product's logo, the one component that draws it (rule 14; docs/PLANO.md, "O logo provisório"). It reads the four
// master SVGs in apps/web/public/brand/ and never redraws them: the provisional art the owner accepted (D12), the mark
// of today (the tile, the ring and the dot, read as the "O") beside the name in Urbanist ExtraBold traced to outlines.
// The official identity replaces those four files and runs `npm run brand:assets`, which derives every raster from them.
//
// The colours belong to the art, so no token tints it: what follows the theme is which file shows, the light surface's
// in light mode and the dark surface's under `.dark`. tone="contrast" is for the deep band (bg-background-deep), dark in
// both modes: the dark surface's file, always. The files are imported, so they ship under a hashed address the browser
// keeps for good, and a missing one fails the build.
import { BRAND } from "@onejur/content";
import lockupDark from "../../public/brand/lockup-dark.svg";
import lockupLight from "../../public/brand/lockup-light.svg";
import markDark from "../../public/brand/mark-dark.svg";
import markLight from "../../public/brand/mark-light.svg";
import { cn } from "./cn.ts";

/** What Next gives for an imported image file. */
interface Art {
  src: string;
  width: number;
  height: number;
}

const ART: Record<"lockup" | "mark", { light: Art; dark: Art }> = {
  lockup: { light: lockupLight, dark: lockupDark },
  mark: { light: markLight, dark: markDark },
};

/** The height it is drawn at unless a class says otherwise: the 27 px of the header rows. */
const HEIGHT = 27;

export function Logo({
  tone = "default",
  variant = "lockup",
  className,
}: {
  /** "contrast": on the deep band, dark in both modes. */
  tone?: "default" | "contrast";
  /** "mark": the mark alone, square. */
  variant?: "lockup" | "mark";
  className?: string;
}) {
  const { light, dark } = ART[variant];
  const deep = tone === "contrast";
  return (
    <svg
      className={cn("shrink-0", className)}
      width={Math.round((HEIGHT * light.width) / light.height)}
      height={HEIGHT}
      viewBox={`0 0 ${light.width} ${light.height}`}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={BRAND.name}
    >
      {deep ? null : <image href={light.src} width={light.width} height={light.height} className="dark:hidden" />}
      <image
        href={dark.src}
        width={dark.width}
        height={dark.height}
        className={deep ? undefined : "hidden dark:inline"}
      />
    </svg>
  );
}
