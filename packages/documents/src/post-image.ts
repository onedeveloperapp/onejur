import jpeg from "jpeg-js";

/**
 * A slide of the firm's art as the JPEG the firm posts on Instagram or Facebook (parity MK-050; ONE's 0387). A feed takes
 * a JPEG of at most 8 MB and compresses again anything above it, so the slide keeps its colours whole (4:4:4, no chroma
 * subsampling, which blurs the edge of a letter on a coloured ground) at the highest quality that still fits. The
 * encoder is jpeg-js (BSD-3-Clause), plain JavaScript that writes every component at full resolution: it runs in the
 * page that draws the art on OneJur's server, where the browser's own JPEG would subsample, and in Node alike.
 */

/** The most a feed takes for one image. */
export const POST_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/** From the sharpest to the lightest: the first that fits is kept. */
export const POST_IMAGE_QUALITIES = [92, 88, 84, 80, 76, 72, 68] as const;

export type PostImage = { bytes: Uint8Array; width: number; height: number };

/**
 * The RGBA pixels of a slide (the canvas's own, row by row) as the JPEG a feed takes. Throws `post_image_too_large`
 * when no quality brings it under the limit (`most`, the feed's 8 MB unless a test says otherwise).
 */
export function postJpeg(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  most: number = POST_IMAGE_MAX_BYTES,
): PostImage {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error("post_image_size");
  }
  if (rgba.length !== width * height * 4) throw new Error("post_image_size");
  for (const quality of POST_IMAGE_QUALITIES) {
    const out = jpeg.encode({ data: rgba, width, height }, quality);
    const bytes = new Uint8Array(out.data.buffer, out.data.byteOffset, out.data.byteLength);
    if (bytes.byteLength <= most) return { bytes, width, height };
  }
  throw new Error("post_image_too_large");
}

/** Whether a JPEG keeps every component at full resolution: its frame header samples Y, Cb and Cr 1 by 1. */
export function isFullChroma(bytes: Uint8Array): boolean {
  for (let i = 2; i + 3 < bytes.length;) {
    if (bytes[i] !== 0xff) return false;
    const marker = bytes[i + 1]!;
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (marker === 0xc0 || marker === 0xc2) {
      const components = bytes[i + 9]!;
      if (components !== 3) return false;
      for (let c = 0; c < 3; c += 1) if (bytes[i + 11 + c * 3] !== 0x11) return false;
      return true;
    }
    i += 2 + length;
  }
  return false;
}
