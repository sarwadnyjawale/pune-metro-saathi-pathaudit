import { sanitizePublicReport, type PublicReport } from '../schemas/report.schema.ts';
import { MemoryReportRepository } from './memoryRepository.ts';
import {
  applyReportFilters,
  loadDemoReports,
  type ReportFilter,
  type ReportRepository,
} from './repository.ts';

interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  doubleValue?: number;
  integerValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') return { doubleValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return null;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('doubleValue' in val) return val.doubleValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('arrayValue' in val) {
    return (val.arrayValue?.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

async function fetchMetadataAccessToken(): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token ?? null;
  } catch {
    return null;
  }
}

export class FirestoreRestRepository implements ReportRepository {
  private readonly projectId: string;
  private readonly databaseId: string;
  private readonly demoReports: PublicReport[];

  constructor(projectId: string, databaseId = '(default)') {
    this.projectId = projectId;
    this.databaseId = databaseId;
    this.demoReports = loadDemoReports();
  }

  getStorageMode(): 'firestore' | 'memory' {
    return 'firestore';
  }

  isDurable(): boolean {
    return true;
  }

  private baseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}/documents`;
  }

  async listReports(filter?: ReportFilter): Promise<PublicReport[]> {
    const token = await fetchMetadataAccessToken();
    if (!token) {
      throw new Error('Firestore metadata access token unavailable.');
    }
    const url = `${this.baseUrl()}/reports?pageSize=100`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(`Firestore list failed with status ${res.status}`);
    }
    const data = (await res.json()) as {
      documents?: Array<{ fields?: Record<string, FirestoreValue> }>;
    };
    const userReports: PublicReport[] = [];
    for (const doc of data.documents ?? []) {
      if (!doc.fields) continue;
      const obj = fromFirestoreValue({ mapValue: { fields: doc.fields } }) as PublicReport;
      if (obj && obj.verification_status === 'user_confirmed') {
        userReports.push(sanitizePublicReport(obj));
      }
    }
    return applyReportFilters([...userReports, ...this.demoReports], filter);
  }

  async getReportById(reportId: string): Promise<PublicReport | null> {
    const demoFound = this.demoReports.find((d) => d.report_id === reportId);
    if (demoFound) return sanitizePublicReport(demoFound);

    const token = await fetchMetadataAccessToken();
    if (!token) return null;

    const url = `${this.baseUrl()}/reports/${encodeURIComponent(reportId)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`Firestore get failed with status ${res.status}`);
    }
    const doc = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    if (!doc.fields) return null;
    const obj = fromFirestoreValue({ mapValue: { fields: doc.fields } }) as PublicReport;
    if (obj.verification_status !== 'user_confirmed') return null;
    return sanitizePublicReport(obj);
  }

  async createReport(report: PublicReport): Promise<PublicReport> {
    if (report.verification_status !== 'user_confirmed' || report.is_demo) {
      throw new Error('Only user_confirmed reports may be written to Firestore.');
    }
    const sanitized = sanitizePublicReport(report);
    const token = await fetchMetadataAccessToken();
    if (!token) {
      throw new Error('Firestore metadata access token unavailable.');
    }

    const encodedDocId = encodeURIComponent(sanitized.report_id);
    const url = `${this.baseUrl()}/reports?documentId=${encodedDocId}`;
    const firestoreFields = toFirestoreValue(sanitized).mapValue?.fields ?? {};
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields: firestoreFields }),
    });
    if (!res.ok) {
      throw new Error(`Firestore create failed with status ${res.status}`);
    }
    return sanitized;
  }
}

let singletonRepo: ReportRepository | null = null;

export async function initializeReportRepository(): Promise<ReportRepository> {
  if (singletonRepo) return singletonRepo;

  const firestoreEnabled = process.env.FIRESTORE_ENABLED === 'true';
  const projectId = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const databaseId = process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)';

  if (firestoreEnabled && projectId) {
    const token = await fetchMetadataAccessToken();
    if (token) {
      const candidate = new FirestoreRestRepository(projectId, databaseId);
      try {
        await candidate.listReports({ limit: 1 });
        singletonRepo = candidate;
        return singletonRepo;
      } catch {
        // Fall back cleanly if Firestore database is not provisioned or IAM is restricted
      }
    }
  }

  singletonRepo = new MemoryReportRepository();
  return singletonRepo;
}

export async function getReportRepository(): Promise<ReportRepository> {
  return initializeReportRepository();
}
