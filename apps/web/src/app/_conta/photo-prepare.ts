// The photo a person picked, cut by the browser before it is sent (parity ID-039): the largest square at its middle,
// drawn into a PNG of 256 by 256, so nothing else of the picture leaves the device.
const SIDE = 256;

export const PHOTO_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;

export async function preparePhoto(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  try {
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE;
    const context = canvas.getContext("2d");
    if (!context || side < 1) throw new Error("image_unreadable");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, SIDE, SIDE);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("image_unreadable");
    return png;
  } finally {
    image.close();
  }
}
