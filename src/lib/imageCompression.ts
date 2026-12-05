export interface PreparedImageResult {
  file: File;
  previewUrl: string;
  originalBytes: number;
  compressedBytes: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  exifStripped: boolean;
  wasCompressed: boolean;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_PRE_COMPRESS_BYTES = 20 * 1024 * 1024;

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image file.'));
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

export async function prepareAndCompressImage(inputFile: File): Promise<PreparedImageResult> {
  const mime = inputFile.type.toLowerCase();
  if (!ACCEPTED_TYPES.has(mime)) {
    throw new Error('Unsupported format. Please select a JPEG, PNG, or WebP photograph.');
  }
  if (inputFile.size === 0) {
    throw new Error('The selected image file is empty.');
  }
  if (inputFile.size > MAX_PRE_COMPRESS_BYTES) {
    throw new Error('Image file is larger than 20 MB. Please choose a smaller photograph.');
  }

  const objectUrl = URL.createObjectURL(inputFile);
  try {
    const img = await loadImageElement(objectUrl);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetWidth = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const targetHeight = Math.max(1, Math.round((img.naturalHeight || 600) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (inputFile.size <= MAX_UPLOAD_BYTES) {
        return {
          file: inputFile,
          previewUrl: objectUrl,
          originalBytes: inputFile.size,
          compressedBytes: inputFile.size,
          mimeType: mime as 'image/jpeg' | 'image/png' | 'image/webp',
          exifStripped: false,
          wasCompressed: false,
        };
      }
      throw new Error('Browser canvas compression unavailable for an image over 8 MB.');
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    // Re-encoding via Canvas strips EXIF metadata (including device GPS tags) while preserving visual crack/obstruction detail.
    const outputMime: 'image/jpeg' | 'image/webp' = mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    let quality = 0.84;
    let blob = await canvasToBlob(canvas, outputMime, quality);

    while (blob && blob.size > 520 * 1024 && quality > 0.68) {
      quality = Math.max(0.68, quality - 0.08);
      blob = await canvasToBlob(canvas, outputMime, quality);
    }

    if (!blob) {
      throw new Error('Failed to encode compressed photograph.');
    }

    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error('Compressed photograph still exceeds 8 MB. Please select a lower-resolution photo.');
    }

    const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
    const cleanFile = new File([blob], `pathaudit-photo.${ext}`, { type: outputMime });
    const cleanPreviewUrl = URL.createObjectURL(cleanFile);
    URL.revokeObjectURL(objectUrl);

    return {
      file: cleanFile,
      previewUrl: cleanPreviewUrl,
      originalBytes: inputFile.size,
      compressedBytes: cleanFile.size,
      mimeType: outputMime,
      exifStripped: true,
      wasCompressed: cleanFile.size < inputFile.size || scale < 1,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function formatKilobytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
