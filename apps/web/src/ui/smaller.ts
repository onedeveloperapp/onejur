// A photo made smaller in the browser before it is sent (docs/PLANO.md 4.6): the model reads it as well, and it goes
// faster on a phone's network. Shared by every island that sends a document.

/** The longest side and the most bytes a photo goes with. */
const LONGEST = 2000;
const MOST_IMAGE_BYTES = 3_500_000;

/** A photo made smaller (a JPEG of 2000 pixels at most) when it is larger than that; anything else as it is. */
export async function smaller(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MOST_IMAGE_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ?? file;
}
