const COMPRESSIBLE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/bmp"]);

const DEFAULT_MAX_DIMENSION = 2560;
const DEFAULT_QUALITY = 0.8;

/**
 * Re-encode a raster image to WebP on the client.
 * Returns null when the file is not a compressible image, decoding fails,
 * or the WebP result is not smaller than the original (original is kept).
 */
export async function compressImageToWebp(
  file: File,
  maxDimension = DEFAULT_MAX_DIMENSION,
  quality = DEFAULT_QUALITY,
): Promise<File | null> {
  if (!COMPRESSIBLE_IMAGE_TYPES.has(file.type)) {
    return null;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", quality);
    });
    if (!blob || blob.size >= file.size) {
      return null;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName || "image"}.webp`, { type: "image/webp" });
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
