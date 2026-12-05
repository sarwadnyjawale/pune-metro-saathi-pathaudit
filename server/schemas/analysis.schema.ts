import { z } from 'zod';

export const IMAGE_RELEVANCE_VALUES = ['relevant', 'unclear', 'not_relevant'] as const;

export const ISSUE_CATEGORY_VALUES = [
  'damaged_footpath',
  'obstructed_pathway',
  'obstructive_parking',
  'blocked_accessibility_ramp',
  'missing_curb_ramp',
  'pedestrian_crossing_issue',
  'construction_obstruction',
  'waterlogging',
  'no_issue_visible',
  'other',
  'unclear',
] as const;

export const ACCESSIBILITY_IMPACT_VALUES = ['possible', 'likely', 'unknown'] as const;

export const ISSUE_NATURE_VALUES = ['temporary', 'structural', 'uncertain'] as const;

export const PRIORITY_VALUES = ['low', 'moderate', 'high', 'urgent', 'unknown'] as const;

export const EVIDENCE_QUALITY_VALUES = ['clear', 'limited', 'insufficient'] as const;

export const GeminiAnalysisSchema = z.object({
  image_relevance: z.enum(IMAGE_RELEVANCE_VALUES),
  issue_category: z.enum(ISSUE_CATEGORY_VALUES),
  visibly_observed: z.array(z.string().trim().min(1).max(320)).min(1).max(8),
  reasonably_inferred: z.array(z.string().trim().min(1).max(320)).max(6),
  uncertain_or_needs_verification: z.array(z.string().trim().min(1).max(320)).min(1).max(6),
  accessibility_impacts: z.object({
    pedestrians: z.enum(ACCESSIBILITY_IMPACT_VALUES),
    wheelchair_users: z.enum(ACCESSIBILITY_IMPACT_VALUES),
    senior_citizens: z.enum(ACCESSIBILITY_IMPACT_VALUES),
    visually_impaired_users: z.enum(ACCESSIBILITY_IMPACT_VALUES),
  }),
  issue_nature: z.enum(ISSUE_NATURE_VALUES),
  priority_factors: z.array(z.string().trim().min(1).max(240)).max(6),
  suggested_priority: z.enum(PRIORITY_VALUES),
  recommended_follow_up: z.string().trim().min(1).max(450),
  evidence_quality: z.enum(EVIDENCE_QUALITY_VALUES),
  needs_human_verification: z.literal(true),
});

export type GeminiAnalysis = z.infer<typeof GeminiAnalysisSchema>;
export type IssueCategory = (typeof ISSUE_CATEGORY_VALUES)[number];
export type PriorityLevel = (typeof PRIORITY_VALUES)[number];
export type AccessibilityImpactLevel = (typeof ACCESSIBILITY_IMPACT_VALUES)[number];
export type IssueNature = (typeof ISSUE_NATURE_VALUES)[number];
export type EvidenceQuality = (typeof EVIDENCE_QUALITY_VALUES)[number];

export const AnalyzeImageBodySchema = z.object({
  station_id: z.string().trim().max(80).optional(),
});
