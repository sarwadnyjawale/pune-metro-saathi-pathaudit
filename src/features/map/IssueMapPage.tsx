import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { FileText, Loader2, RefreshCw } from 'lucide-react';
import { PriorityBadge } from '../../components/PriorityBadge';
import { StatusNotice } from '../../components/StatusNotice';
import {
  ACCESSIBILITY_LABELS,
  formatTimestamp,
  ISSUE_CATEGORY_LABELS,
  LOCATION_PRECISION_LABELS,
  PUBLISHABLE_CATEGORY_OPTIONS,
} from '../../lib/labels';
import type { PublicReport, StationRecord } from '../../types/report';

interface IssueMapPageProps {
  stations: StationRecord[];
  reports: PublicReport[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onDraftComplaint: (report: PublicReport) => void;
}

type QuickFilter = 'all' | 'accessibility' | 'high_priority';
type SourceFilter = 'all' | 'user_report' | 'demo';

export function IssueMapPage({
  stations,
  reports,
  loading,
  error,
  onRefresh,
  onDraftComplaint,
}: IssueMapPageProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedReport, setSelectedReport] = useState<PublicReport | null>(null);
  const [tileError, setTileError] = useState(false);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (sourceFilter === 'user_report' && r.is_demo) return false;
      if (sourceFilter === 'demo' && !r.is_demo) return false;
      if (categoryFilter !== 'all' && r.issue_category !== categoryFilter) return false;
      if (quickFilter === 'high_priority') {
        if (r.user_confirmed_priority !== 'high' && r.user_confirmed_priority !== 'urgent') {
          return false;
        }
      }
      if (quickFilter === 'accessibility') {
        const isAcc =
          r.accessibility_impacts.wheelchair_users === 'likely' ||
          r.accessibility_impacts.senior_citizens === 'likely' ||
          r.accessibility_impacts.visually_impaired_users === 'likely' ||
          r.issue_category === 'blocked_accessibility_ramp' ||
          r.issue_category === 'missing_curb_ramp';
        if (!isAcc) return false;
      }
      return true;
    });
  }, [reports, quickFilter, sourceFilter, categoryFilter]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [18.5204, 73.8567],
      zoom: 13,
      zoomControl: true,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    });
    tileLayer.on('tileerror', () => {
      setTileError(true);
    });
    tileLayer.addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    // Verified Pune Metro station markers
    stations.forEach((st) => {
      const marker = L.circleMarker([st.latitude, st.longitude], {
        radius: 6,
        color: '#1d4ed8',
        fillColor: '#ffffff',
        fillOpacity: 1,
        weight: 2.5,
      });
      marker.bindPopup(
        `<div><strong>${escapeHtml(st.station_name)} Metro Station</strong><br/><span>${escapeHtml(st.line_name)}</span><br/><small>Verified station coordinate</small></div>`
      );
      marker.addTo(layer);
    });

    // Generalized approximate report markers (never exact coordinates)
    filteredReports.forEach((r) => {
      if (!r.public_location) return;
      const isDemo = r.is_demo;
      const isUrgentOrHigh =
        r.user_confirmed_priority === 'urgent' || r.user_confirmed_priority === 'high';

      const color = isDemo ? '#475569' : isUrgentOrHigh ? '#b45309' : '#15803d';
      const fillColor = isDemo ? '#94a3b8' : isUrgentOrHigh ? '#f59e0b' : '#22c55e';

      const marker = L.circleMarker([r.public_location.lat, r.public_location.lng], {
        radius: isDemo ? 9 : 10,
        color,
        fillColor,
        fillOpacity: isDemo ? 0.45 : 0.75,
        weight: 2,
        dashArray: isDemo ? '4 3' : undefined,
      });

      const title = ISSUE_CATEGORY_LABELS[r.issue_category];
      const badgeLine = isDemo
        ? 'DEMO DATA (Sample Record)'
        : 'User-confirmed — not independently verified';
      const precisionLine = LOCATION_PRECISION_LABELS[r.location_precision];

      marker.bindPopup(
        `<div style="min-width:190px"><strong>${escapeHtml(title)}</strong><br/><small>${escapeHtml(badgeLine)}</small><br/><small>${escapeHtml(r.station_name ?? 'Pune Corridor')} · ${escapeHtml(precisionLine)}</small></div>`
      );
      marker.on('click', () => {
        setSelectedReport(r);
      });
      marker.addTo(layer);
    });
  }, [stations, filteredReports]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Pune Metro Corridor Issue Map</h1>
          <p className="text-sm text-slate-600">
            Showing verified Metro stations, published user-confirmed reports (approximate locations only), and clearly labelled DEMO records.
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

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl">
          {(
            [
              ['all', 'All issues'],
              ['accessibility', 'Accessibility'],
              ['high_priority', 'High / Urgent'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setQuickFilter(id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                quickFilter === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by source type"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800"
        >
          <option value="all">All sources (Live + DEMO)</option>
          <option value="user_report">Live user-confirmed only</option>
          <option value="demo">DEMO data only</option>
        </select>

        <select
          aria-label="Filter by issue category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800"
        >
          <option value="all">All categories</option>
          {PUBLISHABLE_CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <StatusNotice tone="danger" title="Could not load reports">
          <p>{error}</p>
        </StatusNotice>
      )}

      {tileError && (
        <StatusNotice tone="warning" title="Map tiles unavailable — use report list below">
          <p>
            OpenStreetMap map tiles could not be loaded right now. All published approximate reports remain accessible in the list below.
          </p>
        </StatusNotice>
      )}

      {/* Map + Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-[360px] md:h-[460px]" />
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>Blue ring: Verified Metro Station · Solid circle: User-confirmed (approximate) · Dashed slate: DEMO</span>
            <span>© OpenStreetMap contributors</span>
          </div>
        </div>

        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          {selectedReport ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">
                  {selectedReport.is_demo
                    ? 'DEMO DATA · Sample illustration'
                    : 'User-confirmed — not independently verified'}
                </p>
                <h2 className="text-lg font-bold text-slate-900">
                  {ISSUE_CATEGORY_LABELS[selectedReport.issue_category]}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={selectedReport.user_confirmed_priority} />
                  <span className="text-xs text-slate-600">
                    {LOCATION_PRECISION_LABELS[selectedReport.location_precision]}
                  </span>
                </div>
              </div>

              <dl className="space-y-1.5 text-xs border-t border-slate-100 pt-3">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Station area</dt>
                  <dd className="font-medium text-slate-900">
                    {selectedReport.station_name ?? 'Unspecified / Manual'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Recorded</dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {formatTimestamp(selectedReport.created_at)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Public grid</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {selectedReport.public_location
                      ? `${selectedReport.public_location.lat}, ${selectedReport.public_location.lng}`
                      : 'None'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Authority check</dt>
                  <dd className="font-medium text-slate-900">Requires manual verification</dd>
                </div>
              </dl>

              <div className="space-y-1.5 border-t border-slate-100 pt-3">
                <h3 className="text-xs font-semibold text-slate-800">Visibly observed</h3>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                  {selectedReport.visibly_observed.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Accessibility considerations</p>
                <p>
                  Wheelchair: {ACCESSIBILITY_LABELS[selectedReport.accessibility_impacts.wheelchair_users]} · Seniors:{' '}
                  {ACCESSIBILITY_LABELS[selectedReport.accessibility_impacts.senior_citizens]}
                </p>
              </div>

              {selectedReport.verification_status === 'user_confirmed' && !selectedReport.is_demo && (
                <button
                  type="button"
                  onClick={() => onDraftComplaint(selectedReport)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Draft Bilingual Complaint</span>
                </button>
              )}
            </div>
          ) : (
            <div className="py-10 text-center space-y-2 text-sm text-slate-600">
              <p className="font-medium text-slate-800">Select a marker or report row</p>
              <p className="text-xs">
                Tap any map marker or choose a report from the list below to inspect approximate details or draft a complaint.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Report List Fallback & Full Directory */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Published Reports List ({filteredReports.length})
          </h2>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-blue-700" />}
        </div>

        {filteredReports.length === 0 ? (
          <p className="text-sm text-slate-600 py-4">No published reports match the current filters.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredReports.map((r) => (
              <div
                key={r.report_id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setSelectedReport(r)}
                  className="text-left space-y-1 cursor-pointer flex-1"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {r.is_demo ? 'DEMO DATA' : 'User-confirmed'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{r.station_name ?? 'Unspecified area'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{LOCATION_PRECISION_LABELS[r.location_precision]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTimestamp(r.created_at)}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {ISSUE_CATEGORY_LABELS[r.issue_category]}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-1">{r.visibly_observed[0]}</p>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <PriorityBadge priority={r.user_confirmed_priority} />
                  {r.verification_status === 'user_confirmed' && !r.is_demo && (
                    <button
                      type="button"
                      onClick={() => onDraftComplaint(r)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      Draft
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
