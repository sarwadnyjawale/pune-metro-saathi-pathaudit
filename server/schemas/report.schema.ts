import { z } from 'zod';
import {
  ACCESSIBILITY_IMPACT_VALUES,
  ISSUE_CATEGORY_VALUES,
  ISSUE_NATURE_VALUES,
  PRIORITY_VALUES,
} from './analysis.schema.ts';

export const PUBLISHABLE_ISSUE_CATEGORIES = ISSUE_CATEGORY_VALUES.filter(
  (c) => c !== 'unclear' && c !== 'no_issue_visible'
) as [
  'damaged_footpath',
  'obstructed_pathway',
  'obstructive_parking',
  'blocked_accessibility_ramp',
  'missing_curb_ramp',
  'pedestrian_crossing_issue',
  'construction_obstruction',
  'waterlogging',
  'other',
];

export const LOCATION_SOURCES = ['gps', 'map_pin', 'station_approximate', 'unknown'] as const;
export const LOCATION_PRECISIONS = ['approximate', 'station_area', 'unknown'] as const;

export const CreateReportRequestSchema = z
  .object({
    verification_status: z.literal('user_confirmed'),
    publication_consent: z.literal(true),
    image_relevance: z.literal('relevant').default('relevant'),
    evidence_quality: z.enum(['clear', 'limited']).default('clear'),
    issue_category: z.enum(PUBLISHABLE_ISSUE_CATEGORIES),
    suggested_priority: z.enum(PRIORITY_VALUES),
    user_confirmed_priority: z.enum(PRIORITY_VALUES),
    visibly_observed: z.array(z.string().trim().min(2).max(280)).min(1).max(8),
    reasonably_inferred: z.array(z.string().trim().min(1).max(280)).max(6),
    uncertain_or_needs_verification: z.array(z.string().trim().min(1).max(280)).min(1).max(6),
    accessibility_impacts: z.object({
      pedestrians: z.enum(ACCESSIBILITY_IMPACT_VALUES),
      wheelchair_users: z.enum(ACCESSIBILITY_IMPACT_VALUES),
      senior_citizens: z.enum(ACCESSIBILITY_IMPACT_VALUES),
      visually_impaired_users: z.enum(ACCESSIBILITY_IMPACT_VALUES),
    }),
    issue_nature: z.enum(ISSUE_NATURE_VALUES),
    recommended_follow_up: z.string().trim().min(2).max(400),
    station_id: z.string().trim().max(80).nullable().optional(),
    location_source: z.enum(LOCATION_SOURCES),
    transient_coordinates: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .nullable()
      .optional(),
  })
  .strict();

export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;
export type LocationSource = (typeof LOCATION_SOURCES)[number];
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number];

export interface PublicReport {
  report_id: string;
  schema_version: string;
  created_at: string;
  source_type: 'user_report' | 'demo';
  is_demo: boolean;
  issue_category: (typeof ISSUE_CATEGORY_VALUES)[number];
  suggested_priority: (typeof PRIORITY_VALUES)[number];
  user_confirmed_priority: (typeof PRIORITY_VALUES)[number];
  visibly_observed: string[];
  reasonably_inferred: string[];
  uncertain_or_needs_verification: string[];
  accessibility_impacts: {
    pedestrians: (typeof ACCESSIBILITY_IMPACT_VALUES)[number];
    wheelchair_users: (typeof ACCESSIBILITY_IMPACT_VALUES)[number];
    senior_citizens: (typeof ACCESSIBILITY_IMPACT_VALUES)[number];
    visually_impaired_users: (typeof ACCESSIBILITY_IMPACT_VALUES)[number];
  };
  issue_nature: (typeof ISSUE_NATURE_VALUES)[number];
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

export function sanitizePublicReport(raw: PublicReport): PublicReport {
  return {
    report_id: String(raw.report_id),
    schema_version: String(raw.schema_version || '1.2'),
    created_at: String(raw.created_at),
    source_type: raw.source_type === 'demo' ? 'demo' : 'user_report',
    is_demo: Boolean(raw.is_demo),
    issue_category: raw.issue_category,
    suggested_priority: raw.suggested_priority,
    user_confirmed_priority: raw.user_confirmed_priority,
    visibly_observed: Array.isArray(raw.visibly_observed) ? raw.visibly_observed.map(String) : [],
    reasonably_inferred: Array.isArray(raw.reasonably_inferred) ? raw.reasonably_inferred.map(String) : [],
    uncertain_or_needs_verification: Array.isArray(raw.uncertain_or_needs_verification)
      ? raw.uncertain_or_needs_verification.map(String)
      : [],
    accessibility_impacts: {
      pedestrians: raw.accessibility_impacts.pedestrians,
      wheelchair_users: raw.accessibility_impacts.wheelchair_users,
      senior_citizens: raw.accessibility_impacts.senior_citizens,
      visually_impaired_users: raw.accessibility_impacts.visually_impaired_users,
    },
    issue_nature: raw.issue_nature,
    recommended_follow_up: String(raw.recommended_follow_up),
    station_id: raw.station_id ? String(raw.station_id) : null,
    station_name: raw.station_name ? String(raw.station_name) : null,
    public_location:
      raw.public_location &&
      typeof raw.public_location.lat === 'number' &&
      typeof raw.public_location.lng === 'number'
        ? {
            lat: Math.round(raw.public_location.lat * 1000) / 1000,
            lng: Math.round(raw.public_location.lng * 1000) / 1000,
          }
        : null,
    location_source: raw.location_source,
    location_precision: raw.location_precision,
    publication_consent_at: raw.publication_consent_at ? String(raw.publication_consent_at) : null,
    verification_status: raw.verification_status === 'demo' ? 'demo' : 'user_confirmed',
    image_retention: 'session_only',
    responsible_authority_candidate: String(raw.responsible_authority_candidate || 'requires_manual_verification'),
  };
}
