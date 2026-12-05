import crypto from 'crypto';
import { Router } from 'express';
import { createBestEffortRateLimiter } from '../middleware/rateLimit.ts';
import {
  CreateReportRequestSchema,
  sanitizePublicReport,
  type PublicReport,
} from '../schemas/report.schema.ts';
import { resolveResponsibleAuthorityCandidate } from '../services/jurisdiction.ts';
import { getStationById, resolvePublicLocation } from '../services/location.ts';
import { getReportRepository } from '../storage/firestoreRepository.ts';

export const reportsRouter = Router();

const createReportLimiter = createBestEffortRateLimiter({
  name: 'create-report',
  windowMs: 60 * 1000,
  maxRequests: 20,
});

reportsRouter.get('/', async (req, res, next) => {
  try {
    const repo = await getReportRepository();
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const sourceType =
      req.query.source_type === 'user_report' || req.query.source_type === 'demo'
        ? req.query.source_type
        : undefined;

    const reports = await repo.listReports({
      station_id: typeof req.query.station_id === 'string' && req.query.station_id ? req.query.station_id : undefined,
      category: typeof req.query.category === 'string' && req.query.category ? req.query.category : undefined,
      priority: typeof req.query.priority === 'string' && req.query.priority ? req.query.priority : undefined,
      source_type: sourceType,
      accessibility_only: req.query.accessibility_only === 'true',
      limit: Number.isFinite(limitRaw) ? limitRaw : 50,
    });

    res.json({
      reports: reports.map(sanitizePublicReport),
      storage_mode: repo.getStorageMode(),
      durable: repo.isDurable(),
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/:id', async (req, res, next) => {
  try {
    const reportId = String(req.params.id || '').trim();
    if (!reportId || reportId.length > 100) {
      res.status(400).json({ error: 'Invalid report identifier.', code: 'INVALID_ID' });
      return;
    }
    const repo = await getReportRepository();
    const found = await repo.getReportById(reportId);
    if (!found) {
      res.status(404).json({ error: 'Published report not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json({ report: sanitizePublicReport(found) });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/', createReportLimiter, async (req, res, next) => {
  try {
    const parsed = CreateReportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Report must be user_confirmed, include affirmative publication_consent, and contain valid structured fields.',
        details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const input = parsed.data;

    const obsText = input.visibly_observed.join(' ');
    if (
      /\b(inside (a |the )?(metro |subway |rail )?(train|coach|carriage|cabin)|train interior|metro coach|subway car|train cabin|passengers (seated|sitting|standing) inside|indoor room|no outdoor pedestrian|no footpath visible|unrelated to pedestrian)\b/i.test(
        obsText
      )
    ) {
      res.status(422).json({
        error:
          'Observations indicate this photograph does not show outdoor pedestrian infrastructure. Keep it in local Needs Review or retake a photo.',
        code: 'IRRELEVANT_OBSERVATION',
      });
      return;
    }

    if (
      input.evidence_quality !== 'clear' &&
      (input.user_confirmed_priority === 'high' || input.user_confirmed_priority === 'urgent')
    ) {
      res.status(422).json({
        error:
          'High or urgent priority cannot be assigned when photographic evidence is limited or insufficient. Lower priority to moderate/low or provide a clearer photo.',
        code: 'INSUFFICIENT_EVIDENCE_FOR_PRIORITY',
      });
      return;
    }

    if (input.station_id && !getStationById(input.station_id)) {
      res.status(400).json({
        error: 'Selected station ID is not in the verified Pune Metro station dataset.',
        code: 'INVALID_STATION_ID',
      });
      return;
    }

    // Generalize coordinates server-side before persistence; exact GPS/pin coords are discarded immediately.
    const location = resolvePublicLocation({
      location_source: input.location_source,
      transient_coordinates: input.transient_coordinates ?? null,
      station_id: input.station_id ?? null,
    });

    const authorityCandidate = resolveResponsibleAuthorityCandidate({
      station_id: location.station_id,
      issue_category: input.issue_category,
    });

    const now = new Date().toISOString();
    const newReport: PublicReport = sanitizePublicReport({
      report_id: `pa-${crypto.randomUUID()}`,
      schema_version: '1.2',
      created_at: now,
      source_type: 'user_report',
      is_demo: false,
      issue_category: input.issue_category,
      suggested_priority: input.suggested_priority,
      user_confirmed_priority: input.user_confirmed_priority,
      visibly_observed: input.visibly_observed,
      reasonably_inferred: input.reasonably_inferred,
      uncertain_or_needs_verification: input.uncertain_or_needs_verification,
      accessibility_impacts: input.accessibility_impacts,
      issue_nature: input.issue_nature,
      recommended_follow_up: input.recommended_follow_up,
      station_id: location.station_id,
      station_name: location.station_name,
      public_location: location.public_location,
      location_source: location.location_source,
      location_precision: location.location_precision,
      publication_consent_at: now,
      verification_status: 'user_confirmed',
      image_retention: 'session_only',
      responsible_authority_candidate: authorityCandidate,
    });

    const repo = await getReportRepository();
    const saved = await repo.createReport(newReport);

    res.status(201).json({
      report: sanitizePublicReport(saved),
      storage_mode: repo.getStorageMode(),
      durable: repo.isDurable(),
    });
  } catch (err) {
    next(err);
  }
});
