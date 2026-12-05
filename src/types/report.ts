import type { AccessibilityImpacts, IssueCategory, IssueNature, PriorityLevel } from './analysis';

export type LocationSource = 'gps' | 'map_pin' | 'station_approximate' | 'unknown';
export type LocationPrecision = 'approximate' | 'station_area' | 'unknown';

export interface StationRecord {
  station_id: string;
  station_name: string;
  station_name_mr?: string;
  line_name: string;
  latitude: number;
  longitude: number;
  source_url: string;
  coordinate_verification_status: string;
}

export interface PublicReport {
  report_id: string;
  schema_version: string;
  created_at: string;
  source_type: 'user_report' | 'demo';
  is_demo: boolean;
  issue_category: IssueCategory;
  suggested_priority: PriorityLevel;
  user_confirmed_priority: PriorityLevel;
  visibly_observed: string[];
  reasonably_inferred: string[];
  uncertain_or_needs_verification: string[];
  accessibility_impacts: AccessibilityImpacts;
  issue_nature: IssueNature;
  recommended_follow_up: string;
  station_id: string | null;
  station_name: string | null;
  public_location: { lat: number; lng: number } | null;
  location_source: LocationSource;
  location_precision: LocationPrecision;
  publication_consent_at: string | null;
  verification_status: 'user_confirmed' | 'demo';
  image_retention: 'session_only';
  responsible_authority_candidate: string;
}

export interface CreateReportPayload {
  verification_status: 'user_confirmed';
  publication_consent: true;
  image_relevance: 'relevant';
  evidence_quality: 'clear' | 'limited';
  issue_category: Exclude<IssueCategory, 'unclear' | 'no_issue_visible'>;
  suggested_priority: PriorityLevel;
  user_confirmed_priority: PriorityLevel;
  visibly_observed: string[];
  reasonably_inferred: string[];
  uncertain_or_needs_verification: string[];
  accessibility_impacts: AccessibilityImpacts;
  issue_nature: IssueNature;
  recommended_follow_up: string;
  station_id: string | null;
  location_source: LocationSource;
  transient_coordinates: { lat: number; lng: number } | null;
}

export interface HealthResponse {
  status: string;
  service: string;
  storage_mode: 'firestore' | 'memory';
  durable: boolean;
  storage_notice: string;
  gemini_configured: boolean;
  gemini_model: string;
  timestamp: string;
}

export interface DashboardSummaryResponse {
  prototype_notice: string;
  storage_mode: 'firestore' | 'memory';
  durable: boolean;
  user_submitted: {
    total: number;
    high_or_urgent_count: number;
    accessibility_related_count: number;
    by_category: Record<string, number>;
    by_station: Record<string, number>;
  };
  demo_records: {
    total: number;
    high_or_urgent_count: number;
    accessibility_related_count: number;
    by_category: Record<string, number>;
    by_station: Record<string, number>;
  };
}
