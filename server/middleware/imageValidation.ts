import multer from 'multer';
import type { NextFunction, Request, Response } from 'express';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB server-side hard limit

const storage = multer.memoryStorage();

export const uploadImageMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 5,
  },
}).single('image');

export function detectImageMimeType(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function handleImageUpload(req: Request, res: Response, next: NextFunction): void {
  uploadImageMiddleware(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: 'Image exceeds the 8 MB server limit. Please choose a smaller photograph.',
          code: 'FILE_TOO_LARGE',
        });
        return;
      }
      res.status(400).json({
        error: `Upload error: ${err.message}`,
        code: 'INVALID_UPLOAD',
      });
      return;
    }
    if (err) {
      res.status(400).json({
        error: 'Unable to process uploaded file.',
        code: 'INVALID_UPLOAD',
      });
      return;
    }

    if (!req.file || !req.file.buffer) {
      res.status(400).json({
        error: 'An image file (JPEG, PNG, or WebP) is required.',
        code: 'MISSING_IMAGE',
      });
      return;
    }

    const detectedMime = detectImageMimeType(req.file.buffer);
    if (!detectedMime) {
      res.status(415).json({
        error: 'Unsupported image format. Only valid JPEG, PNG, and WebP photographs are accepted.',
        code: 'UNSUPPORTED_IMAGE_FORMAT',
      });
      return;
    }

    req.validatedImageMime = detectedMime;
    next();
  });
}

declare global {
  namespace Express {
    interface Request {
      validatedImageMime?: 'image/jpeg' | 'image/png' | 'image/webp';
    }
  }
}
