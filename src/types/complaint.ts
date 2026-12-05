export type ComplaintLanguage = 'en' | 'mr';

export interface ComplaintDraft {
  report_id: string;
  language: ComplaintLanguage;
  title: string;
  body: string;
  recommended_action: string;
  submission_status: 'draft_not_submitted';
  generated_at: string;
  used_template_fallback: boolean;
}
