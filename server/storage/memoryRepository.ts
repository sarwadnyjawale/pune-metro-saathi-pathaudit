import { sanitizePublicReport, type PublicReport } from '../schemas/report.schema.ts';
import {
  applyReportFilters,
  loadDemoReports,
  type ReportFilter,
  type ReportRepository,
} from './repository.ts';

export class MemoryReportRepository implements ReportRepository {
  private readonly userReports = new Map<string, PublicReport>();
  private readonly demoReports: PublicReport[];

  constructor() {
    this.demoReports = loadDemoReports();
  }

  getStorageMode(): 'firestore' | 'memory' {
    return 'memory';
  }

  isDurable(): boolean {
    return false;
  }

  async listReports(filter?: ReportFilter): Promise<PublicReport[]> {
    const combined = [...this.userReports.values(), ...this.demoReports];
    return applyReportFilters(combined, filter);
  }

  async getReportById(reportId: string): Promise<PublicReport | null> {
    const userFound = this.userReports.get(reportId);
    if (userFound) return sanitizePublicReport(userFound);
    const demoFound = this.demoReports.find((d) => d.report_id === reportId);
    return demoFound ? sanitizePublicReport(demoFound) : null;
  }

  async createReport(report: PublicReport): Promise<PublicReport> {
    if (report.verification_status !== 'user_confirmed' || report.is_demo) {
      throw new Error('Only user_confirmed reports may be created via createReport.');
    }
    const sanitized = sanitizePublicReport(report);
    // Bound in-memory store size on single-instance hackathon prototype
    if (this.userReports.size >= 250) {
      const oldestKey = this.userReports.keys().next().value;
      if (oldestKey) this.userReports.delete(oldestKey);
    }
    this.userReports.set(sanitized.report_id, sanitized);
    return sanitized;
  }
}
