import { z } from 'zod';

export const ComplaintRequestSchema = z
  .object({
    language: z.enum(['en', 'mr']),
  })
  .strict();

export const GeminiComplaintSchema = z.object({
  title: z.string().trim().min(5).max(320),
  body: z.string().trim().min(30).max(4000),
  recommended_action: z.string().trim().min(8).max(800),
});

export type ComplaintLanguage = 'en' | 'mr';
export type GeminiComplaint = z.infer<typeof GeminiComplaintSchema>;

export interface ComplaintDraftResponse {
  report_id: string;
  language: ComplaintLanguage;
  title: string;
  body: string;
  recommended_action: string;
  submission_status: 'draft_not_submitted';
  generated_at: string;
  used_template_fallback: boolean;
}
