/** What `build.mjs` writes into the bundle (esbuild's `define`). */

/** OneJur's origin, the one address of the web the extension calls (`ONEJUR_ORIGIN` at build time). */
declare const __ONEJUR_ORIGIN__: string;
/** The manifest's version, said to OneJur in every call. */
declare const __ONEJUR_VERSION__: string;
/**
 * Where OneJur's stand-in court answers (`<origin>/tribunal-substituto`) in a development build, whose origin is the
 * machine itself; an empty string in any other build, which then works on the real courts' hosts alone.
 */
declare const __ONEJUR_STAND_IN__: string;
