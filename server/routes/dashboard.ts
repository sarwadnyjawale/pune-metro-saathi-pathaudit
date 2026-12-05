import { Router } from 'express';
import { getReportRepository } from '../storage/firestoreRepository.ts';

export const dashboardRouter = Router();

dashboardRouter.get('/summary', async (_req, res, next) => {
  try {
    const repo = await getReportRepository();
    const allReports = await repo.listReports({ limit: 100 });

    const userReports = allReports.filter((r) => !r.is_demo && r.source_type === 'user_report');
    const demoReports = allReports.filter((r) => r.is_demo || r.source_type === 'demo');

    const countByCategory = (items: typeof allReports) => {
      const map: Record<string, number> = {};
      for (const r of items) {
        map[r.issue_category] = (map[r.issue_category] ?? 0) + 1;
      }
      return map;
    };

    const countByStation = (items: typeof allReports) => {
      const map: Record<string, number> = {};
      for (const r of items) {
        const key = r.station_name ?? 'Unspecified / Manual area';
        map[key] = (map[key] ?? 0) + 1;
      }
      return map;
    };

    const isHighOrUrgent = (p: string) => p === 'high' || p === 'urgent';
    const isAccessibilityRelated = (r: (typeof allReports)[number]) =>
      r.accessibility_impacts.wheelchair_users === 'likely' ||
      r.accessibility_impacts.senior_citizens === 'likely' ||
      r.accessibility_impacts.visually_impaired_users === 'likely' ||
      r.issue_category === 'blocked_accessibility_ramp' ||
      r.issue_category === 'missing_curb_ramp';

    res.json({
      prototype_notice: 'Hackathon prototype summary counts only — not official municipal statistics.',
      storage_mode: repo.getStorageMode(),
      durable: repo.isDurable(),
      user_submitted: {
        total: userReports.length,
        high_or_urgent_count: userReports.filter((r) => isHighOrUrgent(r.user_confirmed_priority)).length,
        accessibility_related_count: userReports.filter(isAccessibilityRelated).length,
        by_category: countByCategory(userReports),
        by_station: countByStation(userReports),
      },
      demo_records: {
        total: demoReports.length,
        high_or_urgent_count: demoReports.filter((r) => isHighOrUrgent(r.user_confirmed_priority)).length,
        accessibility_related_count: demoReports.filter(isAccessibilityRelated).length,
        by_category: countByCategory(demoReports),
        by_station: countByStation(demoReports),
      },
    });
  } catch (err) {
    next(err);
  }
});
