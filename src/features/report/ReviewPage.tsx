import { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { PriorityBadge } from '../../components/PriorityBadge';
import { StatusNotice } from '../../components/StatusNotice';
import { createReportApi } from '../../lib/api';
import { roundTo3Decimals } from '../../lib/geo';
import {
  ACCESSIBILITY_LABELS,
  EVIDENCE_QUALITY_LABELS,
  ISSUE_CATEGORY_LABELS,
  ISSUE_NATURE_LABELS,
  LOCATION_PRECISION_LABELS,
  PRIORITY_LABELS,
  PUBLISHABLE_CATEGORY_OPTIONS,
} from '../../lib/labels';
import type {
  AccessibilityImpactLevel,
  AccessibilityImpacts,
  AnalyzeImageResponse,
  IssueCategory,
  IssueNature,
  LocalNeedsReviewItem,
  PriorityLevel,
} from '../../types/analysis';
import type { PublicReport, StationRecord } from '../../types/report';
import type { CaptureDraftContext } from './CapturePage';

interface ReviewPageProps {
  analysisResponse: AnalyzeImageResponse;
  captureContext: CaptureDraftContext;
  stations: StationRecord[];
  savedReport: PublicReport | null;
  onKeepNeedsReview: (item: LocalNeedsReviewItem) => void;
  onReportPublished: (report: PublicReport, storageMode: 'firestore' | 'memory') => void;
  onOpenComplaint: (report: PublicReport) => void;
  onOpenMap: () => void;
  onBackToCapture: () => void;
}

const PRIORITY_OPTIONS: PriorityLevel[] = ['low', 'moderate', 'high', 'urgent', 'unknown'];
const ACCESSIBILITY_LEVELS: AccessibilityImpactLevel[] = ['likely', 'possible', 'unknown'];
const NATURE_OPTIONS: IssueNature[] = ['structural', 'temporary', 'uncertain'];

export function ReviewPage({
  analysisResponse,
  captureContext,
  stations,
  savedReport,
  onKeepNeedsReview,
  onReportPublished,
  onOpenComplaint,
  onOpenMap,
  onBackToCapture,
}: ReviewPageProps) {
  const { analysis, warnings } = analysisResponse;

  const isBlockedFromPublishing =
    analysis.image_relevance !== 'relevant' ||
    analysis.evidence_quality === 'insufficient' ||
    analysis.issue_category === 'unclear' ||
    analysis.issue_category === 'no_issue_visible';

  const hasClearEvidence =
    analysis.image_relevance === 'relevant' && analysis.evidence_quality === 'clear';

  const initialPriority: PriorityLevel =
    !hasClearEvidence &&
    (analysis.suggested_priority === 'high' || analysis.suggested_priority === 'urgent')
      ? 'moderate'
      : analysis.suggested_priority;

  const [issueCategory, setIssueCategory] = useState<IssueCategory>(analysis.issue_category);
  const [confirmedPriority, setConfirmedPriority] = useState<PriorityLevel>(initialPriority);
  const [issueNature, setIssueNature] = useState<IssueNature>(analysis.issue_nature);
  const [observed, setObserved] = useState<string[]>(analysis.visibly_observed);
  const [inferred, setInferred] = useState<string[]>(analysis.reasonably_inferred);
  const [uncertain, setUncertain] = useState<string[]>(analysis.uncertain_or_needs_verification);
  const [accessibility, setAccessibility] = useState<AccessibilityImpacts>(analysis.accessibility_impacts);
  const [followUp, setFollowUp] = useState<string>(analysis.recommended_follow_up);
  const [stationId, setStationId] = useState<string>(captureContext.stationId ?? '');
  const [browserNote, setBrowserNote] = useState<string>(captureContext.browserNote);

  const [newObservedLine, setNewObservedLine] = useState('');
  const [publicationConsent, setPublicationConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedStorageMode, setSavedStorageMode] = useState<'firestore' | 'memory' | null>(null);

  const selectedStation = stations.find((s) => s.station_id === stationId) ?? null;
  const canPublishCategory =
    !isBlockedFromPublishing &&
    issueCategory !== 'unclear' &&
    issueCategory !== 'no_issue_visible';

  function updateArrayItem(
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number,
    value: string
  ) {
    setter((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  }

  function removeArrayItem(setter: React.Dispatch<React.SetStateAction<string[]>>, index: number) {
    setter((prev) => prev.filter((_, idx) => idx !== index));
  }

  function addObservedItem() {
    const trimmed = newObservedLine.trim();
    if (!trimmed || observed.length >= 8) return;
    setObserved((prev) => [...prev, trimmed]);
    setNewObservedLine('');
  }

  function handleSaveNeedsReview() {
    const item: LocalNeedsReviewItem = {
      local_id: `nr-${Date.now()}`,
      created_at: new Date().toISOString(),
      preview_url: captureContext.preparedImage.previewUrl,
      station_id: selectedStation?.station_id ?? null,
      station_name: selectedStation?.station_name ?? null,
      browser_note: browserNote,
      analysis: {
        ...analysis,
        issue_category: issueCategory,
        suggested_priority: confirmedPriority,
        issue_nature: issueNature,
        visibly_observed: observed.filter((s) => s.trim().length > 0),
        reasonably_inferred: inferred.filter((s) => s.trim().length > 0),
        uncertain_or_needs_verification: uncertain.filter((s) => s.trim().length > 0),
        accessibility_impacts: accessibility,
        recommended_follow_up: followUp,
      },
    };
    onKeepNeedsReview(item);
  }

  async function handlePublishConfirmed() {
    if (!canPublishCategory || !publicationConsent) return;
    if (
      analysis.image_relevance !== 'relevant' ||
      analysis.evidence_quality === 'insufficient'
    ) {
      setSaveError(
        'This photograph does not clearly show outdoor pedestrian infrastructure. Please retake a clearer photo or save it locally in Needs Review.'
      );
      return;
    }
    if (
      !hasClearEvidence &&
      (confirmedPriority === 'high' || confirmedPriority === 'urgent')
    ) {
      setSaveError(
        'High or urgent priority requires clear photographic evidence. Select moderate or low priority, or capture a clearer photograph.'
      );
      return;
    }
    const cleanObserved = observed.map((s) => s.trim()).filter((s) => s.length >= 2);
    if (cleanObserved.length === 0) {
      setSaveError('Please keep at least one visible observation before publishing.');
      return;
    }

    const cleanUncertain = uncertain.map((s) => s.trim()).filter(Boolean);
    if (cleanUncertain.length === 0) {
      cleanUncertain.push('On-site field verification and asset ownership check required.');
    }

    setSaving(true);
    setSaveError(null);
    try {
      const effectiveSource =
        captureContext.transientCoordinates &&
        (captureContext.locationSource === 'gps' || captureContext.locationSource === 'map_pin')
          ? captureContext.locationSource
          : stationId
            ? 'station_approximate'
            : 'unknown';

      const result = await createReportApi({
        verification_status: 'user_confirmed',
        publication_consent: true,
        image_relevance: 'relevant',
        evidence_quality: analysis.evidence_quality === 'clear' ? 'clear' : 'limited',
        issue_category: issueCategory as Exclude<IssueCategory, 'unclear' | 'no_issue_visible'>,
        suggested_priority: analysis.suggested_priority,
        user_confirmed_priority: confirmedPriority,
        visibly_observed: cleanObserved.slice(0, 8),
        reasonably_inferred: inferred.map((s) => s.trim()).filter(Boolean).slice(0, 6),
        uncertain_or_needs_verification: cleanUncertain.slice(0, 6),
        accessibility_impacts: accessibility,
        issue_nature: issueNature,
        recommended_follow_up: followUp.trim() || 'On-site inspection recommended.',
        station_id: stationId || null,
        location_source: effectiveSource,
        transient_coordinates:
          effectiveSource === 'gps' || effectiveSource === 'map_pin'
            ? captureContext.transientCoordinates
            : null,
      });
      setSavedStorageMode(result.storage_mode);
      onReportPublished(result.report, result.storage_mode);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save confirmed report right now. Please retry.'
      );
    } finally {
      setSaving(false);
    }
  }

  const publicCoordPreview = captureContext.transientCoordinates
    ? `${roundTo3Decimals(captureContext.transientCoordinates.lat)}, ${roundTo3Decimals(captureContext.transientCoordinates.lng)} (rounded ~100 m grid)`
    : selectedStation
      ? `${roundTo3Decimals(selectedStation.latitude)}, ${roundTo3Decimals(selectedStation.longitude)} (station-area marker)`
      : 'Unspecified (no public map marker)';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Review & Confirm Observation</h1>
          <p className="text-sm text-slate-600">
            Verify and edit every AI finding below. Nothing is published until you explicitly consent and confirm.
          </p>
        </div>
        {!savedReport && (
          <button
            type="button"
            onClick={onBackToCapture}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 cursor-pointer"
          >
            Back to Capture
          </button>
        )}
      </div>

      {savedReport ? (
        <div className="bg-white border border-emerald-300 rounded-2xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">Report Confirmed & Published</h2>
              <p className="text-sm text-slate-700">
                Record ID <span className="font-mono text-xs">{savedReport.report_id}</span> · Labelled{' '}
                <strong>User-confirmed — not independently verified</strong> ·{' '}
                {LOCATION_PRECISION_LABELS[savedReport.location_precision]}
              </p>
              {savedStorageMode === 'memory' && (
                <p className="text-xs text-amber-800 pt-1">
                  Note: In-memory fallback storage is active; published data may reset if the server restarts or redeploys.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onOpenComplaint(savedReport)}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Generate English / Marathi Complaint Draft</span>
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <MapPin className="w-4 h-4" />
              <span>View Approximate Marker on Map</span>
            </button>
          </div>
        </div>
      ) : null}

      {isBlockedFromPublishing && !savedReport && (
        <StatusNotice
          tone="warning"
          title={
            analysis.image_relevance === 'not_relevant'
              ? 'Not relevant to pedestrian infrastructure — publication blocked'
              : analysis.issue_category === 'no_issue_visible'
                ? 'No pedestrian infrastructure issue visible — cannot publish hazard report'
                : 'Unclear or insufficient visual evidence — retake photo or keep local'
          }
        >
          <p>
            {analysis.image_relevance === 'not_relevant'
              ? `This image does not visibly depict outdoor pedestrian infrastructure (${EVIDENCE_QUALITY_LABELS[analysis.evidence_quality]}). To avoid false civic reports, it cannot be published publicly. Retake an outdoor footpath, crossing, or ramp photograph or save this item locally in Needs Review.`
              : analysis.issue_category === 'no_issue_visible'
                ? 'Gemini did not observe a pedestrian hazard in this frame. You can save it locally in Needs Review or return to Capture to photograph a visible issue.'
                : `Photographic evidence is insufficient or unclear (${EVIDENCE_QUALITY_LABELS[analysis.evidence_quality]}). Public reporting is disabled for unclear frames; please retake a clearer photograph or keep this item locally in Needs Review.`}
          </p>
        </StatusNotice>
      )}

      {!isBlockedFromPublishing && !savedReport && warnings.length > 0 && (
        <StatusNotice tone="info" title="Human verification required">
          <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </StatusNotice>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Photo + Location & Evidence Metadata */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <img
              src={captureContext.preparedImage.previewUrl}
              alt="Captured infrastructure photograph"
              className="w-full max-h-72 object-contain rounded-xl bg-slate-900"
            />
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between gap-2">
                <span>Photo retention</span>
                <span className="font-medium text-slate-900">Browser session only</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Evidence quality</span>
                <span className="font-medium text-slate-900">
                  {EVIDENCE_QUALITY_LABELS[analysis.evidence_quality]}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Jurisdiction check</span>
                <span className="font-medium text-slate-900">Requires manual verification</span>
              </div>
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <p className="font-medium text-slate-800">Public location preview</p>
                <p className="font-mono text-[11px] text-slate-600">{publicCoordPreview}</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <label htmlFor="review-station" className="block text-sm font-semibold text-slate-900">
              Verified Station Area
            </label>
            <select
              id="review-station"
              disabled={Boolean(savedReport)}
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            >
              <option value="">Unspecified / Manual area</option>
              {stations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name} — {st.line_name}
                </option>
              ))}
            </select>

            <div className="pt-2 space-y-1.5">
              <label htmlFor="review-browser-note" className="block text-sm font-medium text-slate-800">
                Browser-Only Note (never published or saved)
              </label>
              <textarea
                id="review-browser-note"
                rows={2}
                maxLength={180}
                value={browserNote}
                onChange={(e) => setBrowserNote(e.target.value)}
                placeholder="Private reminder for your browser session only"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Editable Structured Findings */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="review-category" className="block text-sm font-semibold text-slate-900">
                  Issue Category
                </label>
                <select
                  id="review-category"
                  disabled={Boolean(savedReport) || isBlockedFromPublishing}
                  value={issueCategory}
                  onChange={(e) => setIssueCategory(e.target.value as IssueCategory)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-600 text-sm text-slate-900"
                >
                  {(issueCategory === 'unclear' || issueCategory === 'no_issue_visible') && (
                    <option value={issueCategory}>{ISSUE_CATEGORY_LABELS[issueCategory]}</option>
                  )}
                  {PUBLISHABLE_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="review-priority" className="block text-sm font-semibold text-slate-900">
                  Triage Priority (Prototype Suggestion)
                </label>
                <select
                  id="review-priority"
                  disabled={Boolean(savedReport) || isBlockedFromPublishing}
                  value={confirmedPriority}
                  onChange={(e) => setConfirmedPriority(e.target.value as PriorityLevel)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-600 text-sm text-slate-900"
                >
                  {PRIORITY_OPTIONS.map((p) => {
                    const disabledOption = !hasClearEvidence && (p === 'high' || p === 'urgent');
                    return (
                      <option key={p} value={p} disabled={disabledOption}>
                        {PRIORITY_LABELS[p]}
                        {disabledOption ? ' (requires clear photo)' : ''}
                      </option>
                    );
                  })}
                </select>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={confirmedPriority} prefix="Confirmed" />
                  <span className="text-xs text-slate-500">
                    {!hasClearEvidence
                      ? 'High/Urgent disabled without clear evidence'
                      : 'Not an official safety rating'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="review-nature" className="block text-sm font-semibold text-slate-900">
                Issue Nature
              </label>
              <div className="flex flex-wrap gap-2">
                {NATURE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={Boolean(savedReport)}
                    onClick={() => setIssueNature(opt)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                      issueNature === opt
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {ISSUE_NATURE_LABELS[opt]}
                  </button>
                ))}
              </div>
            </div>

            {/* Visibly Observed */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Visibly Observed in Photograph</h3>
              <div className="space-y-2">
                {observed.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled={Boolean(savedReport)}
                      value={line}
                      maxLength={280}
                      onChange={(e) => updateArrayItem(setObserved, idx, e.target.value)}
                      className="flex-1 min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                    />
                    {!savedReport && observed.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove observation"
                        onClick={() => removeArrayItem(setObserved, idx)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
                {!savedReport && observed.length < 8 && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newObservedLine}
                      maxLength={280}
                      onChange={(e) => setNewObservedLine(e.target.value)}
                      placeholder="Add another directly visible fact..."
                      className="flex-1 min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-900 bg-slate-50"
                    />
                    <button
                      type="button"
                      onClick={addObservedItem}
                      className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Reasonably Inferred */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Reasonably Inferred (Needs Context)</h3>
              {inferred.length === 0 ? (
                <p className="text-xs text-slate-500">None listed.</p>
              ) : (
                <div className="space-y-2">
                  {inferred.map((line, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={Boolean(savedReport)}
                        value={line}
                        maxLength={280}
                        onChange={(e) => updateArrayItem(setInferred, idx, e.target.value)}
                        className="flex-1 min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                      />
                      {!savedReport && (
                        <button
                          type="button"
                          aria-label="Remove inference"
                          onClick={() => removeArrayItem(setInferred, idx)}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Uncertain / Needs Verification */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Uncertain / What Cannot Be Determined</h3>
              <div className="space-y-2">
                {uncertain.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled={Boolean(savedReport)}
                      value={line}
                      maxLength={280}
                      onChange={(e) => updateArrayItem(setUncertain, idx, e.target.value)}
                      className="flex-1 min-h-[42px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Accessibility Impacts */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Accessibility Considerations</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['pedestrians', 'General pedestrians'],
                    ['wheelchair_users', 'Wheelchair users'],
                    ['senior_citizens', 'Senior citizens'],
                    ['visually_impaired_users', 'Visually impaired users'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <label htmlFor={`acc-${key}`} className="block text-xs font-medium text-slate-700">
                      {label}
                    </label>
                    <select
                      id={`acc-${key}`}
                      disabled={Boolean(savedReport)}
                      value={accessibility[key]}
                      onChange={(e) =>
                        setAccessibility((prev) => ({
                          ...prev,
                          [key]: e.target.value as AccessibilityImpactLevel,
                        }))
                      }
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                    >
                      {ACCESSIBILITY_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {ACCESSIBILITY_LABELS[lvl]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Recommended Follow-up */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <label htmlFor="review-followup" className="block text-sm font-semibold text-slate-900">
                Recommended Follow-up
              </label>
              <textarea
                id="review-followup"
                rows={2}
                maxLength={400}
                disabled={Boolean(savedReport)}
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>

            {/* Explicit Publication Consent & Actions */}
            {!savedReport && (
              <div className="space-y-4 pt-4 border-t border-slate-200">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 leading-relaxed space-y-1">
                      <p className="font-semibold text-slate-900">Public Publication Disclosure</p>
                      <p>
                        This anonymous prototype has no user accounts and no self-service deletion. Publishing marks the report <strong>User-confirmed — not independently verified</strong> and makes its structured metadata and approximate location (~100 m grid or station area) publicly visible on the Issue Map and API until project-owner cleanup. Your uploaded photograph and browser notes are never stored on the server.
                      </p>
                    </div>
                  </div>

                  <label
                    className={`flex items-start gap-3 min-h-[44px] pt-1 ${
                      isBlockedFromPublishing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={isBlockedFromPublishing}
                      checked={publicationConsent && !isBlockedFromPublishing}
                      onChange={(e) => setPublicationConsent(e.target.checked)}
                      className="mt-1 w-4 h-4 rounded border-slate-400 text-blue-700 focus:ring-blue-700"
                    />
                    <span className="text-xs font-medium text-slate-900 leading-relaxed">
                      {isBlockedFromPublishing
                        ? 'Public publication is disabled because this photograph is not relevant or lacks clear evidence of a pedestrian issue.'
                        : 'I have reviewed these findings and explicitly consent to publishing this non-identifying report and approximate location publicly.'}
                    </span>
                  </label>
                </div>

                {saveError && (
                  <StatusNotice tone="danger" title="Could not publish report">
                    <p>{saveError}</p>
                  </StatusNotice>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    disabled={saving || !publicationConsent || !canPublishCategory}
                    onClick={() => void handlePublishConfirmed()}
                    className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Publishing confirmed report...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm & Publish Report</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveNeedsReview}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Archive className="w-4 h-4" />
                    <span>Keep Local (Needs Review)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
