// What the page that draws the firm's art has for Node's Buffer (worker/build.mjs, arte's bundle): jpeg-js gives its
// JPEG back as Buffer.from(bytes) under a bundler, and a page has no Buffer; a Uint8Array of the same bytes serves.
export const Buffer = { from: (bytes) => Uint8Array.from(bytes) };
