import type {
  AccessibilityImpactLevel,
  EvidenceQuality,
  IssueCategory,
  IssueNature,
  PriorityLevel,
} from '../types/analysis';
import type { LocationPrecision, LocationSource } from '../types/report';

export const ISSUE_CATEGORY_LABELS: Record<IssueCategory, string> = {
  damaged_footpath: 'Damaged footpath',
  obstructed_pathway: 'Obstructed pathway',
  obstructive_parking: 'Obstructive vehicle parking',
  blocked_accessibility_ramp: 'Blocked accessibility ramp',
  missing_curb_ramp: 'Missing curb ramp',
  pedestrian_crossing_issue: 'Pedestrian crossing issue',
  construction_obstruction: 'Construction obstruction / debris',
  waterlogging: 'Waterlogging on walkway',
  no_issue_visible: 'No issue visible in frame',
  other: 'Other pedestrian issue',
  unclear: 'Unclear / insufficient evidence',
};

export const PUBLISHABLE_CATEGORY_OPTIONS: Array<{ value: Exclude<IssueCategory, 'unclear' | 'no_issue_visible'>; label: string }> = [
  { value: 'damaged_footpath', label: 'Damaged footpath' },
  { value: 'obstructed_pathway', label: 'Obstructed pathway' },
  { value: 'obstructive_parking', label: 'Obstructive vehicle parking' },
  { value: 'blocked_accessibility_ramp', label: 'Blocked accessibility ramp' },
  { value: 'missing_curb_ramp', label: 'Missing curb ramp' },
  { value: 'pedestrian_crossing_issue', label: 'Pedestrian crossing issue' },
  { value: 'construction_obstruction', label: 'Construction obstruction / debris' },
  { value: 'waterlogging', label: 'Waterlogging on walkway' },
  { value: 'other', label: 'Other pedestrian issue' },
];

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  urgent: 'Urgent',
  unknown: 'Unknown',
};

export const EVIDENCE_QUALITY_LABELS: Record<EvidenceQuality, string> = {
  clear: 'Clear visual evidence',
  limited: 'Limited visual evidence',
  insufficient: 'Insufficient visual evidence',
};

export const ACCESSIBILITY_LABELS: Record<AccessibilityImpactLevel, string> = {
  likely: 'Likely impact',
  possible: 'Possible impact',
  unknown: 'Unknown from photo',
};

export const ISSUE_NATURE_LABELS: Record<IssueNature, string> = {
  structural: 'Structural',
  temporary: 'Temporary',
  uncertain: 'Uncertain',
};

export const LOCATION_PRECISION_LABELS: Record<LocationPrecision, string> = {
  approximate: 'Approximate (~100 m grid)',
  station_area: 'Station-area estimate',
  unknown: 'Location unspecified',
};

export const LOCATION_SOURCE_LABELS: Record<LocationSource, string> = {
  gps: 'Device GPS (generalized)',
  map_pin: 'Map pin (generalized)',
  station_approximate: 'Selected Metro station area',
  unknown: 'Unspecified / browser note only',
};

export function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}
