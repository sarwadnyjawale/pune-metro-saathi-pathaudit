import type { AnalyzeImageResponse } from '../types/analysis';
import type { ComplaintDraft, ComplaintLanguage } from '../types/complaint';
import type {
  CreateReportPayload,
  DashboardSummaryResponse,
  HealthResponse,
  PublicReport,
  StationRecord,
} from '../types/report';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) {
      throw new Error(`Request failed (${res.status}).`);
    }
    throw new Error('Received an invalid response from the server.');
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status}).`;
    throw new Error(msg);
  }

  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  return parseJsonOrThrow<HealthResponse>(res);
}

export async function fetchStations(): Promise<{ stations: StationRecord[]; note: string }> {
  const res = await fetch('/api/stations');
  return parseJsonOrThrow<{ stations: StationRecord[]; note: string }>(res);
}

export async function analyzeImageApi(params: {
  imageFile: File;
  stationId?: string | null;
}): Promise<AnalyzeImageResponse> {
  const form = new FormData();
  form.append('image', params.imageFile);
  if (params.stationId) {
    form.append('station_id', params.stationId);
  }
  const res = await fetch('/api/analyze-image', {
    method: 'POST',
    body: form,
  });
  return parseJsonOrThrow<AnalyzeImageResponse>(res);
}

export async function fetchReports(filters?: {
  station_id?: string;
  category?: string;
  priority?: string;
  source_type?: 'user_report' | 'demo';
  accessibility_only?: boolean;
}): Promise<{ reports: PublicReport[]; storage_mode: 'firestore' | 'memory'; durable: boolean }> {
  const qs = new URLSearchParams();
  if (filters?.station_id) qs.set('station_id', filters.station_id);
  if (filters?.category) qs.set('category', filters.category);
  if (filters?.priority) qs.set('priority', filters.priority);
  if (filters?.source_type) qs.set('source_type', filters.source_type);
  if (filters?.accessibility_only) qs.set('accessibility_only', 'true');
  const queryStr = qs.toString();
  const res = await fetch(`/api/reports${queryStr ? `?${queryStr}` : ''}`);
  return parseJsonOrThrow<{ reports: PublicReport[]; storage_mode: 'firestore' | 'memory'; durable: boolean }>(res);
}

export async function createReportApi(
  payload: CreateReportPayload
): Promise<{ report: PublicReport; storage_mode: 'firestore' | 'memory'; durable: boolean }> {
  const res = await fetch('/api/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ report: PublicReport; storage_mode: 'firestore' | 'memory'; durable: boolean }>(res);
}

export async function generateComplaintDraftApi(
  reportId: string,
  language: ComplaintLanguage,
  options?: { allowTemplateFallback?: boolean }
): Promise<ComplaintDraft> {
  const qs = options?.allowTemplateFallback ? '?allowTemplateFallback=true' : '';
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}/complaint${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language }),
  });
  return parseJsonOrThrow<ComplaintDraft>(res);
}

export async function fetchDashboardSummary(): Promise<DashboardSummaryResponse> {
  const res = await fetch('/api/dashboard/summary');
  return parseJsonOrThrow<DashboardSummaryResponse>(res);
}
