import { Router } from 'express';
import { createBestEffortRateLimiter, enforceGeminiQuotaGuard } from '../middleware/rateLimit.ts';
import { ComplaintRequestSchema } from '../schemas/complaint.schema.ts';
import { generateComplaintDraft } from '../services/complaint.ts';
import { getReportRepository } from '../storage/firestoreRepository.ts';

export const complaintsRouter = Router();

const complaintLimiter = createBestEffortRateLimiter({
  name: 'generate-complaint',
  windowMs: 60 * 1000,
  maxRequests: 10,
});

complaintsRouter.post('/:id/complaint', complaintLimiter, enforceGeminiQuotaGuard, async (req, res, next) => {
  try {
    const reportId = String(req.params.id || '').trim();
    if (!reportId || reportId.length > 100) {
      res.status(400).json({ error: 'Invalid report identifier.', code: 'INVALID_ID' });
      return;
    }

    const parsedBody = ComplaintRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({
        error: 'Only language ("en" or "mr") is accepted for complaint draft generation.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const repo = await getReportRepository();
    const report = await repo.getReportById(reportId);
    if (!report) {
      res.status(404).json({
        error: 'Published report not found. Save and publish a confirmed report before generating a complaint.',
        code: 'REPORT_NOT_FOUND',
      });
      return;
    }

    if (
      report.verification_status !== 'user_confirmed' ||
      report.issue_category === 'unclear' ||
      report.issue_category === 'no_issue_visible'
    ) {
      res.status(422).json({
        error: 'Only user_confirmed published infrastructure issue reports can generate a civic complaint draft.',
        code: 'REQUIRES_USER_CONFIRMATION',
      });
      return;
    }

    const allowTemplateFallback = req.query.allowTemplateFallback === 'true';
    const draft = await generateComplaintDraft(report, parsedBody.data.language, {
      allowTemplateFallback,
    });

    // Draft is returned directly to browser memory only; never persisted server-side.
    res.json(draft);
  } catch (err) {
    next(err);
  }
});
