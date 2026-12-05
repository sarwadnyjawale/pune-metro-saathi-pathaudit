import type { NextFunction, Request, Response } from 'express';
import { GeminiServiceError } from '../services/gemini.ts';

export function apiErrorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof GeminiServiceError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({
      error: 'Request payload too large.',
      code: 'PAYLOAD_TOO_LARGE',
    });
    return;
  }

  console.error('[PathAudit API Error]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    error: 'An unexpected server error occurred.',
    code: 'INTERNAL_ERROR',
  });
}
