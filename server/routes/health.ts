import { Router } from 'express';
import { getGeminiModelId } from '../services/gemini.ts';
import { getReportRepository } from '../storage/firestoreRepository.ts';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res, next) => {
  try {
    const repo = await getReportRepository();
    const storageMode = repo.getStorageMode();
    const durable = repo.isDurable();
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    );

    res.json({
      status: 'ok',
      service: 'pune-metro-saathi-pathaudit',
      storage_mode: storageMode,
      durable,
      storage_notice:
        storageMode === 'memory'
          ? 'In-memory fallback active: published records may reset on server restart, scaling, or redeploy.'
          : 'Cloud Firestore active for sanitized public report metadata.',
      gemini_configured: geminiConfigured,
      gemini_model: getGeminiModelId(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
