import { ThinkingLevel, Type } from '@google/genai';
import {
  GeminiComplaintSchema,
  type ComplaintDraftResponse,
  type ComplaintLanguage,
} from '../schemas/complaint.schema.ts';
import type { PublicReport } from '../schemas/report.schema.ts';
import { buildComplaintPrompt, COMPLAINT_SYSTEM_INSTRUCTION } from '../prompts/complaint-generation.ts';
import { createGeminiClient, GeminiServiceError, getGeminiModelId, withTimeout } from './gemini.ts';

const COMPLAINT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    body: { type: Type.STRING },
    recommended_action: { type: Type.STRING },
  },
  required: ['title', 'body', 'recommended_action'],
};

const CATEGORY_LABELS_EN: Record<string, string> = {
  damaged_footpath: 'Damaged Footpath',
  obstructed_pathway: 'Obstructed Pedestrian Pathway',
  obstructive_parking: 'Obstructive Vehicle Parking on Walkway',
  blocked_accessibility_ramp: 'Blocked Accessibility Ramp',
  missing_curb_ramp: 'Missing Curb Ramp',
  pedestrian_crossing_issue: 'Pedestrian Crossing Issue',
  construction_obstruction: 'Construction Debris / Obstruction',
  waterlogging: 'Waterlogging on Pedestrian Path',
  other: 'Pedestrian Infrastructure Issue',
};

const CATEGORY_LABELS_MR: Record<string, string> = {
  damaged_footpath: 'खराब किंवा तुटलेला पदपथ',
  obstructed_pathway: 'अडथळा निर्माण झालेला पादचारी मार्ग',
  obstructive_parking: 'पदपथावर अडथळा करणारे वाहन पार्किंग',
  blocked_accessibility_ramp: 'अडवलेला सुलभता रॅम्प',
  missing_curb_ramp: 'कर्ब रॅम्पचा अभाव',
  pedestrian_crossing_issue: 'पादचारी क्रॉसिंग समस्या',
  construction_obstruction: 'बांधकाम साहित्य किंवा राडारोडा अडथळा',
  waterlogging: 'पादचारी मार्गावर पाणी साचणे',
  other: 'पादचारी पायाभूत सुविधा समस्या',
};

export function buildReviewedComplaintTemplate(
  report: PublicReport,
  language: ComplaintLanguage
): ComplaintDraftResponse {
  const areaEn = report.station_name
    ? `approximately near ${report.station_name} Metro Station (${report.location_precision === 'station_area' ? 'station-area estimate' : 'approximate ~100m grid'})`
    : 'at an approximate Pune Metro commuter corridor location (landmark to be confirmed locally)';
  const areaMr = report.station_name
    ? `${report.station_name} मेट्रो स्थानकाच्या अंदाजे परिसरात (अंदाजे क्षेत्र)`
    : 'पुणे मेट्रो पादचारी मार्गाच्या अंदाजे परिसरात (नेमके ठिकाण स्थानिक पातळीवर नमूद करावे)';

  if (language === 'mr') {
    const catMr = CATEGORY_LABELS_MR[report.issue_category] ?? CATEGORY_LABELS_MR.other;
    return {
      report_id: report.report_id,
      language: 'mr',
      title: `तपासणी विनंती: ${catMr} (${report.station_name ?? 'पुणे मेट्रो परिसर'})`,
      body: [
        'प्रति,',
        'संबंधित नागरी प्राधिकरण,',
        '',
        `विषय: ${areaMr} येथील पादचारी मार्गावरील समस्येबाबत तपासणी करण्याची विनंती.`,
        '',
        `नागरिकांच्या निरीक्षणावरून ${areaMr} येथे "${catMr}" ही समस्या नोंदवली गेली आहे (प्राधान्य सूचना: ${report.user_confirmed_priority}).`,
        `दिसलेली निरीक्षणे: ${report.visibly_observed.join('; ')}.`,
        '',
        'सदर नोंदीतील ठिकाण अंदाजे असून जबाबदार प्राधिकरण व प्रत्यक्ष स्थितीची क्षेत्रीय तपासणी आवश्यक आहे.',
      ].join('\n'),
      recommended_action: report.recommended_follow_up,
      submission_status: 'draft_not_submitted',
      generated_at: new Date().toISOString(),
      used_template_fallback: true,
    };
  }

  const catEn = CATEGORY_LABELS_EN[report.issue_category] ?? CATEGORY_LABELS_EN.other;
  return {
    report_id: report.report_id,
    language: 'en',
    title: `Inspection Request: ${catEn} (${report.station_name ?? 'Pune Metro Corridor'})`,
    body: [
      'To,',
      'Concerned civic authority,',
      '',
      `Subject: Request for site inspection regarding ${catEn.toLowerCase()} ${areaEn}.`,
      '',
      `A commuter-confirmed observation reports a "${catEn}" issue ${areaEn} (triage priority: ${report.user_confirmed_priority}).`,
      `Observed conditions: ${report.visibly_observed.join('; ')}.`,
      '',
      'Please note that the public map coordinate is approximate and requires on-site verification of exact spot and asset ownership.',
    ].join('\n'),
    recommended_action: report.recommended_follow_up,
    submission_status: 'draft_not_submitted',
    generated_at: new Date().toISOString(),
    used_template_fallback: true,
  };
}

function parseComplaintJson(rawText: string) {
  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    return GeminiComplaintSchema.safeParse(parsed);
  } catch {
    return { success: false as const };
  }
}

export async function generateComplaintDraft(
  report: PublicReport,
  language: ComplaintLanguage,
  options?: { allowTemplateFallback?: boolean }
): Promise<ComplaintDraftResponse> {
  const ai = createGeminiClient();
  const model = getGeminiModelId();
  const prompt = buildComplaintPrompt(report, language);

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: COMPLAINT_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: COMPLAINT_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      45000,
      'Gemini complaint drafting'
    );

    const rawText = (response.text ?? '').trim();
    const first = parseComplaintJson(rawText);
    if (first.success) {
      return {
        report_id: report.report_id,
        language,
        title: first.data.title,
        body: first.data.body,
        recommended_action: first.data.recommended_action,
        submission_status: 'draft_not_submitted',
        generated_at: new Date().toISOString(),
        used_template_fallback: false,
      };
    }

    console.warn('[PathAudit Complaint Schema Mismatch]', rawText.slice(0, 200));

    // One repair retry
    const repairResponse = await withTimeout(
      ai.models.generateContent({
        model,
        contents: `${prompt}\n\nReturn strictly valid JSON with keys: title, body, recommended_action.`,
        config: {
          systemInstruction: COMPLAINT_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: COMPLAINT_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      25000,
      'Gemini complaint repair'
    );
    const repairedText = (repairResponse.text ?? '').trim();
    const second = parseComplaintJson(repairedText);
    if (second.success) {
      return {
        report_id: report.report_id,
        language,
        title: second.data.title,
        body: second.data.body,
        recommended_action: second.data.recommended_action,
        submission_status: 'draft_not_submitted',
        generated_at: new Date().toISOString(),
        used_template_fallback: false,
      };
    }

    if (options?.allowTemplateFallback) {
      return buildReviewedComplaintTemplate(report, language);
    }

    throw new GeminiServiceError(
      'Unable to format complaint draft cleanly. Your saved report is intact; please retry or use the reviewed template.',
      502,
      'COMPLAINT_INVALID_SCHEMA'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[PathAudit Complaint Gemini Error]', msg);
    if (options?.allowTemplateFallback) {
      return buildReviewedComplaintTemplate(report, language);
    }
    if (err instanceof GeminiServiceError) throw err;
    if (/429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) {
      const isDailyQuota = /per\s*day|GenerateRequestsPerDay/i.test(msg);
      throw new GeminiServiceError(
        isDailyQuota
          ? 'Gemini daily free-tier request quota was reached. Your confirmed report remains safely saved; use the reviewed template fallback below or try again later.'
          : 'Gemini API is momentarily rate-limited. Your confirmed report remains saved; please wait ~30 seconds and retry or use the reviewed template.',
        429,
        'GEMINI_RATE_LIMITED'
      );
    }
    throw new GeminiServiceError(
      'Complaint generation failed temporarily. Your confirmed report remains saved; please retry.',
      502,
      'COMPLAINT_UPSTREAM_FAILED'
    );
  }
}
