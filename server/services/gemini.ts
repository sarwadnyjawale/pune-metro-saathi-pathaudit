import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ACCESSIBILITY_IMPACT_VALUES,
  EVIDENCE_QUALITY_VALUES,
  GeminiAnalysisSchema,
  IMAGE_RELEVANCE_VALUES,
  ISSUE_CATEGORY_VALUES,
  ISSUE_NATURE_VALUES,
  PRIORITY_VALUES,
  type GeminiAnalysis,
} from '../schemas/analysis.schema.ts';
import { buildImageAnalysisPrompt, IMAGE_ANALYSIS_SYSTEM_INSTRUCTION } from '../prompts/image-analysis.ts';

export class GeminiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 502, code = 'GEMINI_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function getGeminiModelId(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'Server-side Gemini API key is not configured. Please check Secrets configuration.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new GeminiServiceError(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`, 504, 'GEMINI_TIMEOUT'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    image_relevance: {
      type: Type.STRING,
      enum: [...IMAGE_RELEVANCE_VALUES],
    },
    issue_category: {
      type: Type.STRING,
      enum: [...ISSUE_CATEGORY_VALUES],
    },
    visibly_observed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    reasonably_inferred: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    uncertain_or_needs_verification: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    accessibility_impacts: {
      type: Type.OBJECT,
      properties: {
        pedestrians: { type: Type.STRING, enum: [...ACCESSIBILITY_IMPACT_VALUES] },
        wheelchair_users: { type: Type.STRING, enum: [...ACCESSIBILITY_IMPACT_VALUES] },
        senior_citizens: { type: Type.STRING, enum: [...ACCESSIBILITY_IMPACT_VALUES] },
        visually_impaired_users: { type: Type.STRING, enum: [...ACCESSIBILITY_IMPACT_VALUES] },
      },
      required: ['pedestrians', 'wheelchair_users', 'senior_citizens', 'visually_impaired_users'],
    },
    issue_nature: {
      type: Type.STRING,
      enum: [...ISSUE_NATURE_VALUES],
    },
    priority_factors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    suggested_priority: {
      type: Type.STRING,
      enum: [...PRIORITY_VALUES],
    },
    recommended_follow_up: {
      type: Type.STRING,
    },
    evidence_quality: {
      type: Type.STRING,
      enum: [...EVIDENCE_QUALITY_VALUES],
    },
    needs_human_verification: {
      type: Type.BOOLEAN,
    },
  },
  required: [
    'image_relevance',
    'issue_category',
    'visibly_observed',
    'reasonably_inferred',
    'uncertain_or_needs_verification',
    'accessibility_impacts',
    'issue_nature',
    'priority_factors',
    'suggested_priority',
    'recommended_follow_up',
    'evidence_quality',
    'needs_human_verification',
  ],
};

const NON_PEDESTRIAN_INTERIOR_PATTERN =
  /\b(inside (a |the )?(metro |subway |rail )?(train|coach|carriage|cabin)|train interior|metro coach|subway car|train cabin|passengers (seated|sitting|standing) inside|indoor room|no outdoor pedestrian|no footpath visible|unrelated to pedestrian)\b/i;

export function enforceEvidenceAndPriorityInvariants(analysis: GeminiAnalysis): GeminiAnalysis {
  const combinedObserved = [...analysis.visibly_observed, ...analysis.uncertain_or_needs_verification].join(' ');
  const looksNonPedestrian = NON_PEDESTRIAN_INTERIOR_PATTERN.test(combinedObserved);

  const normalized: GeminiAnalysis = {
    ...analysis,
    visibly_observed: [...analysis.visibly_observed],
    reasonably_inferred: [...analysis.reasonably_inferred],
    uncertain_or_needs_verification: [...analysis.uncertain_or_needs_verification],
    accessibility_impacts: { ...analysis.accessibility_impacts },
    priority_factors: [...analysis.priority_factors],
    needs_human_verification: true,
  };

  if (looksNonPedestrian && normalized.image_relevance === 'relevant') {
    normalized.image_relevance = 'not_relevant';
  }

  // Gate 1: Irrelevant, unclear, or insufficient visual evidence cannot classify a hazard or assign high/urgent priority
  if (normalized.image_relevance !== 'relevant' || normalized.evidence_quality === 'insufficient') {
    if (normalized.image_relevance === 'relevant') {
      normalized.image_relevance = 'unclear';
    }
    normalized.issue_category = 'unclear';
    normalized.evidence_quality = 'insufficient';
    normalized.suggested_priority = 'unknown';
    normalized.issue_nature = 'uncertain';
    normalized.accessibility_impacts = {
      pedestrians: 'unknown',
      wheelchair_users: 'unknown',
      senior_citizens: 'unknown',
      visually_impaired_users: 'unknown',
    };
    normalized.priority_factors = [
      'Visual evidence is insufficient or unrelated to outdoor pedestrian infrastructure.',
    ];
    normalized.recommended_follow_up =
      'Retake a clear photograph showing the outdoor footpath, curb ramp, or pedestrian crossing, or keep this item in local Needs Review.';
    return normalized;
  }

  // Gate 2: Clean/unobstructed walkway must never carry an elevated hazard priority
  if (normalized.issue_category === 'no_issue_visible') {
    normalized.suggested_priority = 'low';
    normalized.accessibility_impacts = {
      pedestrians: 'unknown',
      wheelchair_users: 'unknown',
      senior_citizens: 'unknown',
      visually_impaired_users: 'unknown',
    };
    return normalized;
  }

  // Gate 3: Unclear category cannot carry high/urgent triage priority
  if (normalized.issue_category === 'unclear') {
    normalized.suggested_priority = 'unknown';
    return normalized;
  }

  // Gate 4: Limited visual evidence cannot auto-assign high or urgent priority
  if (
    normalized.evidence_quality === 'limited' &&
    (normalized.suggested_priority === 'high' || normalized.suggested_priority === 'urgent')
  ) {
    normalized.suggested_priority = 'moderate';
    normalized.uncertain_or_needs_verification.push(
      'Visual evidence quality is limited; triage priority was capped at moderate pending a clearer photo or on-site check.'
    );
  }

  return normalized;
}

function parseAndValidateAnalysis(rawText: string): { ok: true; data: GeminiAnalysis } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Response was not valid JSON.' };
  }

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const candidate = parsed as Record<string, unknown>;
    candidate.needs_human_verification = true;
  }

  const result = GeminiAnalysisSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { ok: false, error: issues };
  }
  return { ok: true, data: enforceEvidenceAndPriorityInvariants(result.data) };
}

export async function analyzePedestrianImage(params: {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  stationContext?: string | null;
}): Promise<{ analysis: GeminiAnalysis; model: string; repaired: boolean }> {
  const ai = createGeminiClient();
  const model = getGeminiModelId();
  const base64Data = params.buffer.toString('base64');

  const imagePart = {
    inlineData: {
      mimeType: params.mimeType,
      data: base64Data,
    },
  };
  const promptPart = {
    text: buildImageAnalysisPrompt(params.stationContext),
  };

  let rawResponseText = '';
  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: { parts: [imagePart, promptPart] },
        config: {
          systemInstruction: IMAGE_ANALYSIS_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ANALYSIS_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      45000,
      'Gemini image analysis'
    );
    rawResponseText = (response.text ?? '').trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[PathAudit Image Gemini Error]', msg);
    if (err instanceof GeminiServiceError) throw err;
    if (/429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) {
      const isDailyQuota = /per\s*day|GenerateRequestsPerDay/i.test(msg);
      throw new GeminiServiceError(
        isDailyQuota
          ? 'Gemini daily free-tier request quota was reached. Your photo and inputs are preserved; please try again later or keep this item in local Needs Review.'
          : 'Gemini API is momentarily rate-limited. Please wait ~30 seconds and retry; your photo and inputs are preserved.',
        429,
        'GEMINI_RATE_LIMITED'
      );
    }
    throw new GeminiServiceError(
      'Unable to complete Gemini image analysis right now. Your photo and inputs have been preserved.',
      502,
      'GEMINI_UPSTREAM_FAILED'
    );
  }

  const firstAttempt = parseAndValidateAnalysis(rawResponseText);
  if (firstAttempt.ok) {
    return { analysis: firstAttempt.data, model, repaired: false };
  }

  // Controlled single repair retry for malformed structured output
  try {
    const repairPrompt = {
      text: `Your previous JSON output failed schema validation (${firstAttempt.error}). Re-examine the image and return valid JSON strictly matching all required fields and enum values. Previous output:\n${rawResponseText.slice(0, 1200)}`,
    };
    const repairResponse = await withTimeout(
      ai.models.generateContent({
        model,
        contents: { parts: [imagePart, repairPrompt] },
        config: {
          systemInstruction: IMAGE_ANALYSIS_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ANALYSIS_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      }),
      22000,
      'Gemini schema repair'
    );
    const repairedText = (repairResponse.text ?? '').trim();
    const secondAttempt = parseAndValidateAnalysis(repairedText);
    if (secondAttempt.ok) {
      return { analysis: secondAttempt.data, model, repaired: true };
    }
    throw new GeminiServiceError(
      'Gemini returned an invalid structured response after retry. Your photo is preserved; please try again.',
      502,
      'GEMINI_INVALID_SCHEMA'
    );
  } catch (err) {
    if (err instanceof GeminiServiceError) throw err;
    throw new GeminiServiceError(
      'Gemini schema repair retry failed. Your photo and form inputs are preserved.',
      502,
      'GEMINI_REPAIR_FAILED'
    );
  }
}
