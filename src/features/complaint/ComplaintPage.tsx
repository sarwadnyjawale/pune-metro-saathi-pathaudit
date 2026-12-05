import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { StatusNotice } from '../../components/StatusNotice';
import { generateComplaintDraftApi } from '../../lib/api';
import { ISSUE_CATEGORY_LABELS, LOCATION_PRECISION_LABELS } from '../../lib/labels';
import type { ComplaintDraft, ComplaintLanguage } from '../../types/complaint';
import type { PublicReport } from '../../types/report';

interface ComplaintPageProps {
  report: PublicReport;
  onOpenMap: () => void;
}

export function ComplaintPage({ report, onOpenMap }: ComplaintPageProps) {
  const [language, setLanguage] = useState<ComplaintLanguage>('en');
  const [draft, setDraft] = useState<ComplaintDraft | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');
  const [localLandmark, setLocalLandmark] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function requestDraft(targetLang: ComplaintLanguage, useTemplateFallback = false) {
    setLoading(true);
    setError(null);
    setDraft(null);
    try {
      const result = await generateComplaintDraftApi(report.report_id, targetLang, {
        allowTemplateFallback: useTemplateFallback,
      });
      setDraft(result);
      setTitle(result.title);
      setBody(result.body);
      setRecommendedAction(result.recommended_action);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Complaint generation failed. Your confirmed report remains safely saved.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void requestDraft(language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.report_id, language]);

  function handleAddLocalLandmark() {
    const clean = localLandmark.trim();
    if (!clean) return;
    const prefix =
      language === 'mr'
        ? `\n\nस्थानिक खूण / चौक (वापरकर्त्याने जोडलेले): ${clean}`
        : `\n\nPublic landmark / intersection (added locally): ${clean}`;
    setBody((prev) => `${prev.trim()}${prefix}`);
    setLocalLandmark('');
  }

  function composeFullText(): string {
    return [
      'CIVIC COMPLAINT DRAFT — NOT SUBMITTED',
      '',
      title.trim(),
      '',
      body.trim(),
      '',
      language === 'mr'
        ? `शिफारस केलेली तपासणी / कार्यवाही: ${recommendedAction.trim()}`
        : `Recommended inspection / action: ${recommendedAction.trim()}`,
      '',
      `Report reference: ${report.report_id} (approximate location; manual submission required)`,
    ].join('\n');
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(composeFullText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Clipboard write was blocked by the browser. Please copy text manually from the fields.');
    }
  }

  function handleDownloadTxt() {
    const blob = new Blob([composeFullText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pathaudit-draft-${language}-${report.report_id.slice(0, 8)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleShare() {
    const text = composeFullText();
    if (navigator.share) {
      try {
        await navigator.share({
          title: title.trim() || 'PathAudit Civic Complaint Draft',
          text,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back silently to copy
      }
    }
    await handleCopy();
  }

  return (
    <div className="space-y-6">
      {/* Prominent NOT SUBMITTED Header */}
      <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-sm font-bold tracking-wide text-amber-950">
              CIVIC COMPLAINT DRAFT — NOT SUBMITTED
            </p>
            <p className="text-xs text-amber-900">
              This draft stays in your browser memory only and is never stored on the server or sent automatically to PMC, Traffic Police, Maha Metro, or PMRDA.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenMap}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100/60 text-xs font-semibold text-amber-950 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MapPin className="w-4 h-4" />
          <span>View Saved Report on Map</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Saved Public Facts Context */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">Confirmed Source Report</h2>
            <p className="text-xs font-mono text-slate-500 break-all">{report.report_id}</p>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Issue</dt>
              <dd className="font-medium text-slate-900 text-right">
                {ISSUE_CATEGORY_LABELS[report.issue_category]}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Station area</dt>
              <dd className="font-medium text-slate-900 text-right">
                {report.station_name ?? 'Unspecified'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Location precision</dt>
              <dd className="font-medium text-slate-900 text-right">
                {LOCATION_PRECISION_LABELS[report.location_precision]}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Authority status</dt>
              <dd className="font-medium text-slate-900 text-right">Requires manual verification</dd>
            </div>
          </dl>

          <div className="pt-3 border-t border-slate-100 space-y-1.5">
            <p className="text-xs font-semibold text-slate-800">Add Public Landmark Locally</p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Optional: append a nearby public intersection or metro gate to your browser draft. Never enter a home address, name, phone number, or plate number.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={120}
                value={localLandmark}
                onChange={(e) => setLocalLandmark(e.target.value)}
                placeholder="e.g., Near Gate 2 corner"
                className="flex-1 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={handleAddLocalLandmark}
                className="min-h-[40px] px-3 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer"
              >
                Insert
              </button>
            </div>
          </div>
        </aside>

        {/* Right: Editable Bilingual Draft */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('mr')}
                className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  language === 'mr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                मराठी (Marathi)
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void requestDraft(language)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Regenerate</span>
            </button>
          </div>

          {draft && draft.language === language && draft.used_template_fallback && (
            <StatusNotice tone="warning" title="Reviewed template fallback in use (offline fallback)">
              <p className="text-xs">
                This draft was built from a reviewed static template because live Gemini generation was bypassed or unavailable. Please verify wording carefully before sending.
              </p>
            </StatusNotice>
          )}

          {draft && draft.language === language && !draft.used_template_fallback && (
            <StatusNotice tone="info" title="Live Gemini AI draft generated">
              <p className="text-xs">
                Generated live via Gemini in {draft.language === 'mr' ? 'Marathi (मराठी)' : 'English'} strictly from your confirmed observations (kept in browser session memory only).
              </p>
            </StatusNotice>
          )}

          {error && (
            <StatusNotice tone="danger" title="Complaint draft generation issue">
              <p className="text-xs mb-2">{error}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void requestDraft(language, false)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Retry with Gemini
                </button>
                <button
                  type="button"
                  onClick={() => void requestDraft(language, true)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-900 text-xs font-semibold cursor-pointer"
                >
                  Use Reviewed Template Fallback
                </button>
              </div>
            </StatusNotice>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
              <p className="text-sm">
                {language === 'mr'
                  ? 'मराठी मसुदा तयार केला जात आहे...'
                  : 'Preparing formal English complaint draft...'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="draft-title" className="block text-sm font-semibold text-slate-900">
                  Subject / Title
                </label>
                <input
                  id="draft-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="draft-body" className="block text-sm font-semibold text-slate-900">
                  Complaint Body (Editable)
                </label>
                <textarea
                  id="draft-body"
                  rows={9}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 leading-relaxed bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="draft-action" className="block text-sm font-semibold text-slate-900">
                  Recommended Inspection Request
                </label>
                <textarea
                  id="draft-action"
                  rows={2}
                  value={recommendedAction}
                  onChange={(e) => setRecommendedAction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <button
                  type="button"
                  disabled={!body.trim()}
                  onClick={() => void handleCopy()}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied' : 'Copy Draft'}</span>
                </button>

                <button
                  type="button"
                  disabled={!body.trim()}
                  onClick={handleDownloadTxt}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>Download .TXT</span>
                </button>

                <button
                  type="button"
                  disabled={!body.trim()}
                  onClick={() => void handleShare()}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
