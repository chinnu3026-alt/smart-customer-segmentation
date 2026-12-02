import { useCallback, useEffect, useState } from 'react';
import { FileText, Menu, Upload } from 'lucide-react';
import { AIInsightsView } from './components/AIInsightsView';
import { BehaviourView } from './components/BehaviourView';
import { CleaningView } from './components/CleaningView';
import { DashboardView } from './components/DashboardView';
import { EDAView } from './components/EDAView';
import { ReportsView } from './components/ReportsView';
import { SegmentationView } from './components/SegmentationView';
import { SettingsView } from './components/SettingsView';
import { NAV_ITEMS, type NavSection, Sidebar } from './components/Sidebar';
import { UploadView } from './components/UploadView';
import type { FullWorkspaceState, UserPreferences } from './types/analytics';
import { api } from './utils/api';
import { generatePdfReport } from './utils/pdfReport';

const DEFAULT_PREFS: UserPreferences = {
  currencySymbol: '$',
  defaultK: 5,
  defaultIqrMultiplier: 1.5,
  analystName: 'Lead Data Analyst',
  organizationName: 'Data Mining Lab',
  compactTables: false,
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [workspace, setWorkspace] = useState<FullWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const refreshWorkspace = useCallback(async () => {
    try {
      setErrorBanner(null);
      const data = await api.getWorkspace();
      setWorkspace(data);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkspace();
  }, [refreshWorkspace]);

  const handleUploadFile = async (file: File) => {
    setBusyAction(true);
    setErrorBanner(null);
    try {
      const next = await api.uploadDataset(file);
      setWorkspace(next);
    } finally {
      setBusyAction(false);
    }
  };

  const handleLoadSample = async () => {
    setBusyAction(true);
    setErrorBanner(null);
    try {
      const next = await api.loadSampleDataset();
      setWorkspace(next);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load sample dataset.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRunSegmentation = async (features: string[], k: number) => {
    const res = await api.runSegmentation(features, k);
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            segmentation: res.segmentation,
            behavior: res.behavior,
            aiInsights: res.aiInsights,
            history: res.history,
          }
        : prev
    );
  };

  const handleGenerateInsights = async () => {
    const insights = await api.generateAIInsights();
    setWorkspace((prev) => (prev ? { ...prev, aiInsights: insights } : prev));
  };

  const handleSavePreferences = async (nextPrefs: Partial<UserPreferences>) => {
    const saved = await api.savePreferences(nextPrefs);
    setWorkspace((prev) => (prev ? { ...prev, preferences: saved } : prev));
  };

  const handleClearHistory = async () => {
    const res = await api.clearHistory();
    setWorkspace((prev) => (prev ? { ...prev, history: res.history } : prev));
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'Dashboard';
  const prefs = workspace?.preferences ?? DEFAULT_PREFS;

  return (
    <div className="min-h-screen flex paper-grid-bg text-[#0F2E2F]">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        analystName={prefs.analystName}
        organizationName={prefs.organizationName}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Cream Paper & Deep Teal Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#FAF7F2]/95 backdrop-blur-sm border-b border-[#E4DDD0] px-4 sm:px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#0F3D3E] hover:bg-[#EFEAE0]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 text-sm min-w-0">
              <span className="font-display font-semibold text-[#0F3D3E] truncate hidden sm:inline whitespace-nowrap">
                Smart Customer Segmentation &amp; Behaviour System
              </span>
              <span className="text-[#B08D3B] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#3D5252] truncate whitespace-nowrap">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {workspace?.dataset ? (
              <button
                type="button"
                onClick={() =>
                  generatePdfReport({
                    dataset: workspace.dataset!,
                    segmentation: workspace.segmentation,
                    behavior: workspace.behavior,
                    aiInsights: workspace.aiInsights,
                    preferences: prefs,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[#E5CE8E]" />
                Export PDF Report
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveSection('upload')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FAF7F2] bg-[#0F3D3E] rounded-lg hover:bg-[#0A2C2D] transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-[#E5CE8E]" />
                Upload Dataset
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {errorBanner && (
            <div className="mb-5 bg-[#FDF2F2] border border-[#E6B8B5] text-[#8F2D26] rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-3">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-36 bg-[#FDFBF7] border border-[#E4DDD0] rounded-2xl" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-28 bg-[#FDFBF7] border border-[#E4DDD0] rounded-xl" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="h-80 bg-[#FDFBF7] border border-[#E4DDD0] rounded-xl" />
                <div className="h-80 bg-[#FDFBF7] border border-[#E4DDD0] rounded-xl" />
              </div>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  dataset={workspace?.dataset ?? null}
                  segmentation={workspace?.segmentation ?? null}
                  behavior={workspace?.behavior ?? null}
                  history={workspace?.history ?? []}
                  preferences={prefs}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'upload' && (
                <UploadView
                  dataset={workspace?.dataset ?? null}
                  loading={busyAction}
                  onUploadFile={handleUploadFile}
                  onLoadSample={handleLoadSample}
                />
              )}

              {activeSection === 'cleaning' && (
                <CleaningView
                  dataset={workspace?.dataset ?? null}
                  onDatasetUpdated={refreshWorkspace}
                />
              )}

              {activeSection === 'eda' && (
                <EDAView dataset={workspace?.dataset ?? null} />
              )}

              {activeSection === 'segmentation' && (
                <SegmentationView
                  dataset={workspace?.dataset ?? null}
                  segmentation={workspace?.segmentation ?? null}
                  preferences={prefs}
                  onRunSegmentation={handleRunSegmentation}
                />
              )}

              {activeSection === 'behaviour' && (
                <BehaviourView
                  behavior={workspace?.behavior ?? null}
                  preferences={prefs}
                />
              )}

              {activeSection === 'ai' && (
                <AIInsightsView
                  dataset={workspace?.dataset ?? null}
                  segmentation={workspace?.segmentation ?? null}
                  aiInsights={workspace?.aiInsights ?? null}
                  onGenerateInsights={handleGenerateInsights}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView
                  dataset={workspace?.dataset ?? null}
                  segmentation={workspace?.segmentation ?? null}
                  behavior={workspace?.behavior ?? null}
                  aiInsights={workspace?.aiInsights ?? null}
                  preferences={prefs}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  preferences={prefs}
                  history={workspace?.history ?? []}
                  onSavePreferences={handleSavePreferences}
                  onClearHistory={handleClearHistory}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
