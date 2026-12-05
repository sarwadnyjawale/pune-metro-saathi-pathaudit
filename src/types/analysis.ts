export type ImageRelevance = 'relevant' | 'unclear' | 'not_relevant';

export type IssueCategory =
  | 'damaged_footpath'
  | 'obstructed_pathway'
  | 'obstructive_parking'
  | 'blocked_accessibility_ramp'
  | 'missing_curb_ramp'
  | 'pedestrian_crossing_issue'
  | 'construction_obstruction'
  | 'waterlogging'
  | 'no_issue_visible'
  | 'other'
  | 'unclear';

export type AccessibilityImpactLevel = 'possible' | 'likely' | 'unknown';
export type IssueNature = 'temporary' | 'structural' | 'uncertain';
export type PriorityLevel = 'low' | 'moderate' | 'high' | 'urgent' | 'unknown';
export type EvidenceQuality = 'clear' | 'limited' | 'insufficient';

export interface AccessibilityImpacts {
  pedestrians: AccessibilityImpactLevel;
  wheelchair_users: AccessibilityImpactLevel;
  senior_citizens: AccessibilityImpactLevel;
  visually_impaired_users: AccessibilityImpactLevel;
}

export interface GeminiAnalysis {
  image_relevance: ImageRelevance;
  issue_category: IssueCategory;
  visibly_observed: string[];
  reasonably_inferred: string[];
  uncertain_or_needs_verification: string[];
  accessibility_impacts: AccessibilityImpacts;
  issue_nature: IssueNature;
  priority_factors: string[];
  suggested_priority: PriorityLevel;
  recommended_follow_up: string;
  evidence_quality: EvidenceQuality;
  needs_human_verification: true;
}

export interface AnalyzeImageResponse {
  analysis: GeminiAnalysis;
  warnings: string[];
  model: string;
  persisted: false;
  image_retention: 'session_only';
}

export interface LocalNeedsReviewItem {
  local_id: string;
  created_at: string;
  preview_url: string;
  station_id: string | null;
  station_name: string | null;
  browser_note: string;
  analysis: GeminiAnalysis;
}
