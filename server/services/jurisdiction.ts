import fs from 'fs';
import path from 'path';

interface AuthorityRulesConfig {
  default_status: string;
  default_addressee_en: string;
  default_addressee_mr: string;
  rules: Array<{
    station_id?: string;
    issue_category?: string;
    candidate: string;
    source_url: string;
  }>;
}

const RULES_PATH = path.resolve(process.cwd(), 'data', 'authority_rules.json');

let cachedRules: AuthorityRulesConfig | null = null;

function loadRules(): AuthorityRulesConfig {
  if (cachedRules) return cachedRules;
  try {
    const raw = fs.readFileSync(RULES_PATH, 'utf-8');
    cachedRules = JSON.parse(raw) as AuthorityRulesConfig;
    return cachedRules;
  } catch {
    return {
      default_status: 'requires_manual_verification',
      default_addressee_en: 'Concerned civic authority',
      default_addressee_mr: 'संबंधित नागरी प्राधिकरण',
      rules: [],
    };
  }
}

export function resolveResponsibleAuthorityCandidate(params: {
  station_id: string | null;
  issue_category: string;
}): string {
  const config = loadRules();
  const matched = config.rules.find(
    (r) =>
      (!r.station_id || r.station_id === params.station_id) &&
      (!r.issue_category || r.issue_category === params.issue_category)
  );
  return matched ? matched.candidate : config.default_status || 'requires_manual_verification';
}
