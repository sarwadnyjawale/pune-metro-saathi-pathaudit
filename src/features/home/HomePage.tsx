import { ArrowRight, Camera, CheckSquare, FileText, MapPin, ShieldAlert } from 'lucide-react';
import { StatusNotice } from '../../components/StatusNotice';
import type { HealthResponse } from '../../types/report';
import type { AppView } from '../../components/AppShell';

interface HomePageProps {
  onNavigate: (view: AppView) => void;
  health: HealthResponse | null;
  localNeedsReviewCount: number;
}

export function HomePage({ onNavigate, health, localNeedsReviewCount }: HomePageProps) {
  return (
    <div className="space-y-8">
      {/* Hero + Primary Workflow Entry */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-slate-600">
              Pune Metro Saathi · Last-Mile Pedestrian Observation
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Turn a footpath photograph into a structured civic record and bilingual draft.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Document broken footpaths, blocked ramps, obstructive parking, or debris along Pune Metro station approaches, verify AI observations yourself, and prepare an editable English or Marathi complaint draft.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('capture')}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Report a Pedestrian Issue</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MapPin className="w-4 h-4" />
              <span>Explore Issue Map</span>
            </button>
          </div>
        </div>

        {/* Public Prototype & Privacy Disclosure */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 md:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0" />
              <h2>Public Prototype & Privacy Notice</h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
              <li>
                <strong className="font-semibold text-slate-900">Anonymous public prototype:</strong> There are no user accounts and no self-service delete control. Published records may remain until project-owner cleanup.
              </li>
              <li>
                <strong className="font-semibold text-slate-900">Approximate public locations:</strong> Exact GPS or pin coordinates are never persisted or mapped. Locations are rounded server-side to ~100 m or station area.
              </li>
              <li>
                <strong className="font-semibold text-slate-900">Observations, not audits:</strong> Confirmed items are marked <em>User-confirmed — not independently verified</em>, not certified accessibility audits.
              </li>
              <li>
                <strong className="font-semibold text-slate-900">Drafts are not submitted:</strong> Bilingual complaint drafts stay in your browser session only and are never automatically sent to authorities.
              </li>
            </ul>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-3">
            <span>
              Storage mode:{' '}
              <strong className="text-slate-900">
                {health?.storage_mode === 'firestore' ? 'Cloud Firestore' : 'In-memory fallback'}
              </strong>
            </span>
            {localNeedsReviewCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('capture')}
                className="text-blue-700 font-medium hover:underline cursor-pointer"
              >
                {localNeedsReviewCount} local Needs Review item{localNeedsReviewCount > 1 ? 's' : ''}
              </button>
            )}
          </div>
        </div>
      </section>

      {health && health.storage_mode === 'memory' && (
        <StatusNotice tone="warning" title="Non-durable prototype storage active">
          <p>
            This instance is running with the disclosed in-memory fallback repository because Cloud Firestore is not attached. Published reports will reset if the server restarts, scales, or redeploys. Sample records are labelled <strong>DEMO</strong>.
          </p>
        </StatusNotice>
      )}

      {/* Workflow Overview */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">How the PathAudit workflow works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Step 1</span>
              <Camera className="w-4 h-4 text-blue-700" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">Capture or Upload</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Take a rear-camera photo or upload from gallery. EXIF metadata is stripped before the photo is sent to Gemini for analysis.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Step 2</span>
              <CheckSquare className="w-4 h-4 text-blue-700" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">Review & Edit</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Inspect observed facts, inferences, and uncertainties. Keep unclear cases local or explicitly consent to publish confirmed findings.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Step 3</span>
              <FileText className="w-4 h-4 text-blue-700" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">Draft Complaint</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              After saving, generate an English or Devanagari Marathi draft in browser memory. Edit, copy, or download to submit manually.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Step 4</span>
              <MapPin className="w-4 h-4 text-blue-700" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">Approximate Map</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Published reports appear on the Pune Metro corridor map using generalized coordinates alongside verified station locations.
            </p>
          </div>
        </div>
      </section>

      {/* Evidence Context (Parisar June 4, 2026 study) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Why structured footpath evidence matters</h2>
          <span className="text-xs text-slate-500">Evidence context · Sample study across five Pune wards</span>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          In an analysis published on 04 June 2026, Parisar examined <strong>302 footpath complaints across five Pune wards</strong> submitted during February–March 2026 and reported that <strong>129 (43%)</strong> were awaiting initial processing, rejected, or stuck, while only <strong>23</strong> were resolved within 15 days. That finding describes the examined five-ward sample—not a citywide failure rate—and PathAudit focuses specifically on helping commuters organize clearer observations and bilingual complaint drafts before manual submission.
        </p>
        <div className="pt-1">
          <a
            href="https://parisarpune.org/what-we-do/urban-transport/analysis-reports/gaps-in-grievance-redress-for-footpath-issue-in-pune"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
          >
            <span>Read Parisar’s report (04 June 2026)</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
