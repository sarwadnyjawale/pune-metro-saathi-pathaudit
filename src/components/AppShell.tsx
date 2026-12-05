import type { ReactNode } from 'react';
import { Camera, FileText, Home, MapPin, BarChart3 } from 'lucide-react';
import type { HealthResponse } from '../types/report';

export type AppView = 'home' | 'capture' | 'review' | 'complaint' | 'map' | 'summary';

interface AppShellProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  canAccessReview: boolean;
  canAccessComplaint: boolean;
  health: HealthResponse | null;
  children: ReactNode;
}

export function AppShell({
  activeView,
  onNavigate,
  canAccessReview,
  canAccessComplaint,
  health,
  children,
}: AppShellProps) {
  const desktopLinks: Array<{ id: AppView; label: string; enabled: boolean }> = [
    { id: 'home', label: 'Home', enabled: true },
    { id: 'map', label: 'Issue Map', enabled: true },
    { id: 'summary', label: 'Summary', enabled: true },
    { id: 'review', label: 'Review', enabled: canAccessReview },
    { id: 'complaint', label: 'Draft', enabled: canAccessComplaint },
  ];

  const mobileTabs: Array<{ id: AppView; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'capture', label: 'Report', icon: Camera },
    { id: 'map', label: 'Map', icon: MapPin },
    { id: 'summary', label: 'Summary', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar: 3-zone contract on desktop, compact 52px header on mobile */}
      <header className="sticky top-0 z-30 h-13 md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-base md:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            PathAudit Pune
          </button>

          {/* Zone 2: Clean single-line text nav links on desktop */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {desktopLinks
              .filter((item) => item.enabled)
              .map((item) => {
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 ${
                      isActive
                        ? 'text-blue-700 border-blue-700'
                        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('capture')}
              className="min-h-[40px] md:min-h-[42px] px-4 py-2 text-xs md:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Report Issue
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 py-5 md:py-8 pb-24 md:pb-12">
        {children}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <p>
            Pune Metro Saathi — PathAudit · Anonymous public hackathon prototype · Locations are approximate · Complaint drafts are not submitted
          </p>
          <p className="font-mono tabular-nums">
            Storage: {health?.storage_mode === 'firestore' ? 'Cloud Firestore' : 'In-memory fallback (non-durable)'}
          </p>
        </div>
      </footer>

      {/* Fixed Mobile Bottom Tab Bar (under 15% mobile viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-15 items-center">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              activeView === tab.id ||
              (tab.id === 'capture' && (activeView === 'review' || activeView === 'complaint'));
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  isActive ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
