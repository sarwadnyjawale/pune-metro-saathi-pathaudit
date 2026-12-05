import { useCallback, useEffect, useState } from 'react';
import { AppShell, type AppView } from './components/AppShell';
import { ComplaintPage } from './features/complaint/ComplaintPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { HomePage } from './features/home/HomePage';
import { IssueMapPage } from './features/map/IssueMapPage';
import { CapturePage, type CaptureDraftContext } from './features/report/CapturePage';
import { ReviewPage } from './features/report/ReviewPage';
import { fetchDashboardSummary, fetchHealth, fetchReports, fetchStations } from './lib/api';
import type { AnalyzeImageResponse, LocalNeedsReviewItem } from './types/analysis';
import type {
  DashboardSummaryResponse,
  HealthResponse,
  PublicReport,
  StationRecord,
} from './types/report';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [stations, setStations] = useState<StationRecord[]>([]);

  const [reports, setReports] = useState<PublicReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);

  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Active workflow session state
  const [activeAnalysis, setActiveAnalysis] = useState<AnalyzeImageResponse | null>(null);
  const [activeCaptureContext, setActiveCaptureContext] = useState<CaptureDraftContext | null>(null);
  const [activeSavedReport, setActiveSavedReport] = useState<PublicReport | null>(null);
  const [complaintTargetReport, setComplaintTargetReport] = useState<PublicReport | null>(null);

  // Browser-session-only Needs Review items (never published or persisted)
  const [localNeedsReviewItems, setLocalNeedsReviewItems] = useState<LocalNeedsReviewItem[]>([]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError(null);
    try {
      const res = await fetchReports();
      setReports(res.reports);
    } catch (err) {
      setReportsError(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setReportsLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await fetchDashboardSummary();
      setSummary(res);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Unable to load summary.');
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth().then(setHealth).catch(() => {});
    void fetchStations()
      .then((res) => setStations(res.stations))
      .catch(() => {});
    void loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (activeView === 'map') {
      void loadReports();
    } else if (activeView === 'summary') {
      void loadSummary();
    }
  }, [activeView, loadReports, loadSummary]);

  function handleAnalysisComplete(result: AnalyzeImageResponse, context: CaptureDraftContext) {
    setActiveAnalysis(result);
    setActiveCaptureContext(context);
    setActiveSavedReport(null);
    setActiveView('review');
  }

  function handleKeepNeedsReview(item: LocalNeedsReviewItem) {
    setLocalNeedsReviewItems((prev) => [item, ...prev.filter((i) => i.local_id !== item.local_id)]);
    setActiveAnalysis(null);
    setActiveCaptureContext(null);
    setActiveSavedReport(null);
    setActiveView('capture');
  }

  function handleResumeNeedsReview(item: LocalNeedsReviewItem) {
    // Re-open local Needs Review item in Review view using its session preview
    const syntheticResponse: AnalyzeImageResponse = {
      analysis: item.analysis,
      warnings: ['Resumed from browser-session Needs Review.'],
      model: health?.gemini_model || 'gemini-4-hydrogen',
      persisted: false,
      image_retention: 'session_only',
    };
    const dummyFile = new File([], 'session-preview.jpg', { type: 'image/jpeg' });
    setActiveAnalysis(syntheticResponse);
    setActiveCaptureContext({
      preparedImage: {
        file: dummyFile,
        previewUrl: item.preview_url,
        originalBytes: 0,
        compressedBytes: 0,
        mimeType: 'image/jpeg',
        exifStripped: true,
        wasCompressed: false,
      },
      stationId: item.station_id,
      locationSource: item.station_id ? 'station_approximate' : 'unknown',
      transientCoordinates: null,
      browserNote: item.browser_note,
    });
    setActiveSavedReport(null);
    setActiveView('review');
  }

  function handleRemoveNeedsReview(localId: string) {
    setLocalNeedsReviewItems((prev) => prev.filter((item) => item.local_id !== localId));
  }

  function handleReportPublished(report: PublicReport) {
    setActiveSavedReport(report);
    setComplaintTargetReport(report);
    setReports((prev) => [report, ...prev]);
  }

  function handleOpenComplaint(report: PublicReport) {
    if (report.verification_status !== 'user_confirmed') return;
    setComplaintTargetReport(report);
    setActiveView('complaint');
  }

  return (
    <AppShell
      activeView={activeView}
      onNavigate={setActiveView}
      canAccessReview={Boolean(activeAnalysis && activeCaptureContext)}
      canAccessComplaint={Boolean(complaintTargetReport)}
      health={health}
    >
      {activeView === 'home' && (
        <HomePage
          onNavigate={setActiveView}
          health={health}
          localNeedsReviewCount={localNeedsReviewItems.length}
        />
      )}

      {activeView === 'capture' && (
        <CapturePage
          stations={stations}
          localNeedsReviewItems={localNeedsReviewItems}
          onAnalysisComplete={handleAnalysisComplete}
          onResumeNeedsReview={handleResumeNeedsReview}
          onRemoveNeedsReview={handleRemoveNeedsReview}
        />
      )}

      {activeView === 'review' && activeAnalysis && activeCaptureContext && (
        <ReviewPage
          analysisResponse={activeAnalysis}
          captureContext={activeCaptureContext}
          stations={stations}
          savedReport={activeSavedReport}
          onKeepNeedsReview={handleKeepNeedsReview}
          onReportPublished={handleReportPublished}
          onOpenComplaint={handleOpenComplaint}
          onOpenMap={() => setActiveView('map')}
          onBackToCapture={() => setActiveView('capture')}
        />
      )}

      {activeView === 'complaint' && complaintTargetReport && (
        <ComplaintPage
          report={complaintTargetReport}
          onOpenMap={() => setActiveView('map')}
        />
      )}

      {activeView === 'map' && (
        <IssueMapPage
          stations={stations}
          reports={reports}
          loading={reportsLoading}
          error={reportsError}
          onRefresh={() => void loadReports()}
          onDraftComplaint={handleOpenComplaint}
        />
      )}

      {activeView === 'summary' && (
        <DashboardPage
          summary={summary}
          loading={summaryLoading}
          error={summaryError}
          onRefresh={() => void loadSummary()}
        />
      )}
    </AppShell>
  );
}
