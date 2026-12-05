import fs from 'fs';
import path from 'path';
import { sanitizePublicReport, type PublicReport } from '../schemas/report.schema.ts';

export interface ReportFilter {
  station_id?: string;
  category?: string;
  priority?: string;
  source_type?: 'user_report' | 'demo';
  accessibility_only?: boolean;
  limit?: number;
}

export interface ReportRepository {
  getStorageMode(): 'firestore' | 'memory';
  isDurable(): boolean;
  listReports(filter?: ReportFilter): Promise<PublicReport[]>;
  getReportById(reportId: string): Promise<PublicReport | null>;
  createReport(report: PublicReport): Promise<PublicReport>;
}

const DEMO_REPORTS_PATH = path.resolve(process.cwd(), 'data', 'demo_reports.json');

export function loadDemoReports(): PublicReport[] {
  try {
    const raw = fs.readFileSync(DEMO_REPORTS_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as PublicReport[];
    return parsed.map((r) =>
      sanitizePublicReport({
        ...r,
        is_demo: true,
        source_type: 'demo',
        verification_status: 'demo',
      })
    );
  } catch {
    return [];
  }
}

export function applyReportFilters(reports: PublicReport[], filter?: ReportFilter): PublicReport[] {
  let result = reports.slice();
  if (filter?.station_id) {
    result = result.filter((r) => r.station_id === filter.station_id);
  }
  if (filter?.category) {
    result = result.filter((r) => r.issue_category === filter.category);
  }
  if (filter?.priority) {
    result = result.filter((r) => r.user_confirmed_priority === filter.priority);
  }
  if (filter?.source_type) {
    result = result.filter((r) => r.source_type === filter.source_type);
  }
  if (filter?.accessibility_only) {
    result = result.filter(
      (r) =>
        r.accessibility_impacts.wheelchair_users === 'likely' ||
        r.accessibility_impacts.senior_citizens === 'likely' ||
        r.accessibility_impacts.visually_impaired_users === 'likely' ||
        r.issue_category === 'blocked_accessibility_ramp' ||
        r.issue_category === 'missing_curb_ramp'
    );
  }
  result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 100);
  return result.slice(0, limit).map(sanitizePublicReport);
}
