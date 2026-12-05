import { Loader2, RefreshCw } from 'lucide-react';
import { StatusNotice } from '../../components/StatusNotice';
import { ISSUE_CATEGORY_LABELS } from '../../lib/labels';
import type { IssueCategory } from '../../types/analysis';
import type { DashboardSummaryResponse } from '../../types/report';

interface DashboardPageProps {
  summary: DashboardSummaryResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function DashboardPage({ summary, loading, error, onRefresh }: DashboardPageProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Prototype Summary</h1>
          <p className="text-sm text-slate-600">
            Hackathon prototype counts separating live user-confirmed reports from DEMO records. Not official municipal statistics.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <StatusNotice tone="danger" title="Could not load summary">
          <p>{error}</p>
        </StatusNotice>
      )}

      {loading && !summary ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
          <span className="text-sm">Loading prototype summary...</span>
        </div>
      ) : summary ? (
        <div className="space-y-6">
          {summary.storage_mode === 'memory' && (
            <StatusNotice tone="warning" title="Non-durable in-memory storage active">
              <p className="text-xs">
                Counts reflect the current server instance memory only and may reset on restart, scaling, or redeploy.
              </p>
            </StatusNotice>
          )}

          {/* Live User Reports Section */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">User-Confirmed Prototype Reports</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-medium text-slate-500">Published user reports</p>
                <p className="text-3xl font-bold text-slate-900 tabular-nums">
                  {summary.user_submitted.total}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-medium text-slate-500">High / Urgent triage</p>
                <p className="text-3xl font-bold text-slate-900 tabular-nums">
                  {summary.user_submitted.high_or_urgent_count}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-medium text-slate-500">Accessibility-related</p>
                <p className="text-3xl font-bold text-slate-900 tabular-nums">
                  {summary.user_submitted.accessibility_related_count}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">By Category (User Reports)</h3>
                {Object.keys(summary.user_submitted.by_category).length === 0 ? (
                  <p className="text-xs text-slate-500">No live user-confirmed reports submitted yet.</p>
                ) : (
                  <dl className="divide-y divide-slate-100 text-sm">
                    {Object.entries(summary.user_submitted.by_category).map(([cat, count]) => (
                      <div key={cat} className="py-2 flex items-center justify-between">
                        <dt className="text-slate-700">
                          {ISSUE_CATEGORY_LABELS[cat as IssueCategory] ?? cat}
                        </dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">{count}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">By Station Area (User Reports)</h3>
                {Object.keys(summary.user_submitted.by_station).length === 0 ? (
                  <p className="text-xs text-slate-500">No live user-confirmed reports submitted yet.</p>
                ) : (
                  <dl className="divide-y divide-slate-100 text-sm">
                    {Object.entries(summary.user_submitted.by_station).map(([station, count]) => (
                      <div key={station} className="py-2 flex items-center justify-between">
                        <dt className="text-slate-700">{station}</dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">{count}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          </section>

          {/* Demo Data Section (Explicitly Separated) */}
          <section className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">DEMO Seed Records (Separated)</h2>
              <span className="text-xs text-slate-500">Sample demonstration records only</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-medium text-slate-600">DEMO records</p>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">
                  {summary.demo_records.total}
                </p>
              </div>
              <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-medium text-slate-600">DEMO High / Urgent</p>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">
                  {summary.demo_records.high_or_urgent_count}
                </p>
              </div>
              <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-medium text-slate-600">DEMO Accessibility-related</p>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">
                  {summary.demo_records.accessibility_related_count}
                </p>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
