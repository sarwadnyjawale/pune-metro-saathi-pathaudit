import { Router } from 'express';
import { handleImageUpload } from '../middleware/imageValidation.ts';
import { createBestEffortRateLimiter, enforceGeminiQuotaGuard } from '../middleware/rateLimit.ts';
import { AnalyzeImageBodySchema } from '../schemas/analysis.schema.ts';
import { analyzePedestrianImage } from '../services/gemini.ts';
import { getStationById } from '../services/location.ts';

export const analysisRouter = Router();

const analyzeRateLimiter = createBestEffortRateLimiter({
  name: 'analyze-image',
  windowMs: 60 * 1000,
  maxRequests: 12,
});

analysisRouter.post('/', analyzeRateLimiter, enforceGeminiQuotaGuard, handleImageUpload, async (req, res, next) => {
  try {
    const bodyCheck = AnalyzeImageBodySchema.safeParse(req.body ?? {});
    if (!bodyCheck.success) {
      res.status(400).json({
        error: 'Invalid station selection parameter.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const stationId = bodyCheck.data.station_id || null;
    const station = stationId ? getStationById(stationId) : null;
    if (stationId && !station) {
      res.status(400).json({
        error: 'Selected station ID was not found in the verified Pune Metro station list.',
        code: 'INVALID_STATION_ID',
      });
      return;
    }

    const mimeType = req.validatedImageMime;
    if (!mimeType || !req.file) {
      res.status(400).json({ error: 'Valid photograph is required.', code: 'MISSING_IMAGE' });
      return;
    }

    const stationContext = station ? `${station.station_name} (${station.line_name})` : null;
    const { analysis, model, repaired } = await analyzePedestrianImage({
      buffer: req.file.buffer,
      mimeType,
      stationContext,
    });

    const warnings: string[] = [
      'AI observation draft only — human verification is required before publishing.',
      'Priority is a prototype triage suggestion, not an official safety rating.',
    ];
    if (analysis.image_relevance !== 'relevant' || analysis.issue_category === 'unclear') {
      warnings.push('Image appears unclear or unrelated to a pedestrian hazard. Keep in local Needs Review or retake the photo.');
    }
    if (analysis.issue_category === 'no_issue_visible') {
      warnings.push('No pedestrian obstruction or defect is clearly visible in this frame. Do not publish a false hazard.');
    }
    if (repaired) {
      warnings.push('Structured output required one format repair check; please review fields carefully.');
    }

    res.json({
      analysis,
      warnings,
      model,
      persisted: false,
      image_retention: 'session_only',
    });
  } catch (err) {
    next(err);
  }
});
