import type { PublicReport } from '../schemas/report.schema.ts';
import type { ComplaintLanguage } from '../schemas/complaint.schema.ts';

export const COMPLAINT_SYSTEM_INSTRUCTION = `You are a civic communication assistant drafting polite, factual, concise pedestrian infrastructure inspection requests from already-confirmed structured report metadata.

CRITICAL RULES:
1. Use ONLY the provided user-confirmed facts, accessibility considerations, and approximate station/area context.
2. NEVER invent measurements, street widths, ward numbers, municipal department names, legal citations, or officer names.
3. NEVER include raw GPS coordinates, phone numbers, email addresses, or personal identifiers.
4. NEVER claim that the complaint has been submitted, received, acknowledged, or assigned.
5. Where location is approximate or station-area only, explicitly state that the location is approximate and requires on-site verification.
6. Address the draft politely to "Concerned civic authority" (in English) or "संबंधित नागरी प्राधिकरण" (in Marathi) unless an exact verified authority is given.
7. When language is "mr", write natural, formal, grammatically accurate Marathi strictly in Devanagari script (not Roman transliteration).
8. Keep output concise: title under 140 characters, body around 100-180 words, and recommended_action under 250 characters.
9. Describe ONLY the confirmed visibly_observed facts and confirmed issue_category. NEVER invent, assume, or introduce any additional footpath defect, ramp obstruction, or outdoor condition that is not explicitly supported by visibly_observed.`;

export function buildComplaintPrompt(report: PublicReport, language: ComplaintLanguage): string {
  const locationContext = report.station_name
    ? `Approximate area: near ${report.station_name} Metro Station (${report.location_precision === 'station_area' ? 'station-area marker, exact hazard spot not pinpointed' : 'approximate area rounded to ~100m grid'})`
    : report.public_location
      ? `Approximate Pune corridor grid (${report.public_location.lat}, ${report.public_location.lng} — rounded to 3 decimal places, ~100m approximate area)`
      : 'Approximate location not specified in public record (user may add a public landmark locally)';

  const languageInstruction =
    language === 'mr'
      ? 'Write title, body, and recommended_action in formal Marathi (Devanagari script only).'
      : 'Write title, body, and recommended_action in formal, clear English.';

  return [
    languageInstruction,
    `Confirmed issue category: ${report.issue_category.replace(/_/g, ' ')}`,
    `User-confirmed triage priority: ${report.user_confirmed_priority}`,
    `Issue nature: ${report.issue_nature}`,
    `Location context: ${locationContext}`,
    `Responsible authority status: ${report.responsible_authority_candidate === 'requires_manual_verification' ? 'Requires manual verification — address to Concerned civic authority' : report.responsible_authority_candidate}`,
    `Confirmed visible observations (DO NOT add unconfirmed defects outside this list): ${report.visibly_observed.join('; ')}`,
    `Accessibility considerations: pedestrians=${report.accessibility_impacts.pedestrians}, wheelchair_users=${report.accessibility_impacts.wheelchair_users}, senior_citizens=${report.accessibility_impacts.senior_citizens}, visually_impaired_users=${report.accessibility_impacts.visually_impaired_users}`,
    `Recommended follow-up: ${report.recommended_follow_up}`,
    'Remind the reader briefly that the observation is commuter-reported and awaits on-site verification.',
  ].join('\n');
}
