// A logo the browser prepares before it is sent (parity ID-032): drawn into a PNG that fits 800 by 400, with the main
// colour the rule marca-v1 reads of it. The brand's card prepares the file a person picked; the letterhead's card, the
// picture of a Word letterhead's header, when the firm has no logo yet (parity ID-033).
import { brandColorOf, fitLogo, LOGO_BOX } from "@onejur/documents/brand";

/** The logo the person picked, drawn into a PNG that fits the box, and the colour the rule reads of it. */
export async function prepareLogo(file: Blob): Promise<{ png: Blob; color: string | null }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // An SVG with no size of its own is drawn to fill the box.
    const size = fitLogo(image.naturalWidth || LOGO_BOX.width, image.naturalHeight || LOGO_BOX.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image_unreadable");
    context.drawImage(image, 0, 0, size.width, size.height);
    let color: string | null = null;
    try {
      const pixels = context.getImageData(0, 0, size.width, size.height).data;
      color = brandColorOf(
        new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
        size.width,
        size.height,
      );
    } catch {
      // A drawing the browser will not let be read gives no colour: the person chooses it.
      color = null;
    }
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("image_unreadable");
    return { png, color };
  } finally {
    URL.revokeObjectURL(url);
  }
}
