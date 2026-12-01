import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  FileUp,
  History,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import { api } from './api';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { PalapaBrandLogo } from './components/PalapaBrandLogo';
import { MrPalapaAssistance } from './components/mr-palapa/MrPalapaAssistance';
import { WorkspacePreferencesModal } from './components/WorkspacePreferencesModal';
import type {
  ActiveEquipmentContext,
  AssistantSettings,
  ConversationRecord,
  DashboardData,
  DocumentSummary,
  EngineeringAnalysisResult,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  NavSection,
  PidExtractionRecord,
  TelemetryDatasetRecord,
  UserRecord,
} from './types';
import { AnalysisView } from './views/AnalysisView';
import { AssistantView } from './views/AssistantView';
import { DashboardView } from './views/DashboardView';
import { HistoryView } from './views/HistoryView';
import { KnowledgeHubView } from './views/KnowledgeHubView';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquareText },
  { id: 'knowledge', label: 'Knowledge Hub', icon: BookOpen },
  { id: 'analysis', label: 'Engineering Analysis', icon: Wrench },
  { id: 'history', label: 'History', icon: History },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Workspace state
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [analyses, setAnalyses] = useState<EngineeringAnalysisResult[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [knowledgeGraph, setKnowledgeGraph] = useState<{
    nodes: KnowledgeGraphNode[];
    edges: KnowledgeGraphEdge[];
  }>({ nodes: [], edges: [] });
  const [pidExtractions, setPidExtractions] = useState<PidExtractionRecord[]>([]);
  const [telemetryDatasets, setTelemetryDatasets] = useState<TelemetryDatasetRecord[]>([]);

  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  // Active workspace selections
  const [activeConversation, setActiveConversation] = useState<ConversationRecord | null>(null);
  const [activeAnalysis, setActiveAnalysis] = useState<EngineeringAnalysisResult | null>(null);
  const [viewedEquipment, setViewedEquipment] = useState<ActiveEquipmentContext | null>(null);
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState<string | null>(null);

  // Modals
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState<number>(1);
  const [previewChunkId, setPreviewChunkId] = useState<string | undefined>(undefined);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  // Settings
  const [settings, setSettings] = useState<AssistantSettings>(() => {
    let proactiveGreetings = true;
    try {
      const saved = window.localStorage.getItem('mr_palapa_proactive_greetings');
      if (saved === 'false') proactiveGreetings = false;
    } catch {
      // Ignore storage errors
    }
    return {
      groundingMode: 'strict_document_first',
      includeFollowUps: true,
      proactiveGreetings,
    };
  });

  const handleUpdateSettings = useCallback((next: AssistantSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(
        'mr_palapa_proactive_greetings',
        String(next.proactiveGreetings)
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const [dashRes, docsRes, convRes, anaRes, usersRes, graphRes, pidRes, telRes] =
        await Promise.all([
          api.getDashboard(),
          api.getDocuments(),
          api.getConversations(),
          api.getAnalyses(),
          api.getUsers(),
          api.getKnowledgeGraph(),
          api.getPidExtractions(),
          api.getTelemetryDatasets(),
        ]);
      setDashboard(dashRes);
      setDocuments(docsRes.documents);
      setConversations(convRes.conversations);
      setAnalyses(anaRes.analyses);
      setUsers(usersRes.users);
      setKnowledgeGraph(graphRes);
      setPidExtractions(pidRes.extractions);
      setTelemetryDatasets(telRes.datasets);

      setActiveConversation((prev) =>
        prev ? convRes.conversations.find((c) => c.id === prev.id) ?? null : null
      );
      setActiveAnalysis((prev) =>
        prev
          ? anaRes.analyses.find((a) => a.id === prev.id) ?? null
          : anaRes.analyses[0] ?? null
      );
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to load PALAPA workspace data.'
      );
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkspace();
  }, [refreshWorkspace]);

  const handleNavigate = (section: NavSection) => {
    setActiveNav(section);
    setMobileMenuOpen(false);
  };

  const handleOpenConversation = (conversationId: string) => {
    const found = conversations.find((c) => c.id === conversationId) ?? null;
    setActiveConversation(found);
    setActiveNav('assistant');
    setMobileMenuOpen(false);
  };

  const handleOpenAnalysis = (analysisId: string) => {
    const found = analyses.find((a) => a.id === analysisId) ?? null;
    setActiveAnalysis(found);
    setActiveNav('analysis');
    setMobileMenuOpen(false);
  };

  const handlePreviewCitation = (
    documentId: string | undefined,
    documentName: string,
    pageNumber: number,
    chunkId?: string
  ) => {
    const matched =
      (documentId ? documents.find((d) => d.id === documentId) : undefined) ??
      documents.find(
        (d) =>
          d.name.toLowerCase() === documentName.toLowerCase() ||
          d.fileName.toLowerCase() === documentName.toLowerCase() ||
          d.name.toLowerCase().includes(documentName.toLowerCase())
      );

    if (matched) {
      setPreviewDocId(matched.id);
      setPreviewPage(pageNumber || 1);
      setPreviewChunkId(chunkId);
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Dashboard';
  const primaryUser = users[0];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#142B50] text-slate-100">
      {/* Brand Header */}
      <div className="border-b border-[#234377] px-5 py-5">
        <div className="flex items-center gap-3">
          <PalapaBrandLogo variant="app-icon" height={38} />
          <div className="min-w-0">
            <PalapaBrandLogo variant="wordmark" tone="light" height={15} className="block" />
            <div className="mt-1 truncate text-[11px] text-[#45DDF5]/90">
              Industrial Intelligence Platform
            </div>
          </div>
        </div>
      </div>

      {/* 5 Main Navigation Modules */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#2776B9] text-white'
                  : 'text-slate-200 hover:bg-[#1B3866] hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-[#45DDF5]' : 'text-slate-300'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active User + Preferences & VALNUSA Attribution Footer */}
      <div className="space-y-3 border-t border-[#234377] px-4 py-4">
        {primaryUser && (
          <div className="rounded-md bg-[#1B3866] px-3 py-2">
            <div className="truncate text-xs font-medium text-white">{primaryUser.name}</div>
            <div className="truncate text-[11px] text-slate-300">{primaryUser.role}</div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setPreferencesOpen(true)}
          className="flex w-full items-center gap-2 rounded-md border border-[#234377] px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1B3866] hover:text-white whitespace-nowrap"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#45DDF5]" />
          <span>Preferences & Storage</span>
        </button>

        <div className="px-1">
          <div className="text-[11px] font-medium text-slate-200">By VALNUSA</div>
          <div className="mt-0.5 text-[11px] text-slate-300/80">
            Industrial, Engineering & Technology
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#142B50]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#234377] lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile/Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-64 max-w-[80vw] flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#DCE4EC] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2.5 text-sm whitespace-nowrap">
              <PalapaBrandLogo variant="wordmark" height={14} />
              <span className="text-slate-400" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-[#142B50]/80">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('knowledge')}
              className="hidden items-center gap-1.5 rounded-md border border-[#DCE4EC] bg-white px-3 py-1.5 text-xs font-medium text-[#142B50] transition-colors hover:bg-slate-50 sm:inline-flex whitespace-nowrap shrink-0"
            >
              <FileUp className="h-3.5 w-3.5 text-[#2776B9]" />
              Upload PDF
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('assistant')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#142B50] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2776B9] whitespace-nowrap shrink-0"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-[#45DDF5]" />
              Ask Mr. Palapa
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 sm:p-6">
          {activeNav === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loadingWorkspace}
              error={workspaceError}
              onRetry={refreshWorkspace}
              onNavigate={handleNavigate}
              onOpenConversation={handleOpenConversation}
              onOpenAnalysis={handleOpenAnalysis}
              onOpenPreferences={() => setPreferencesOpen(true)}
            />
          )}

          {activeNav === 'assistant' && (
            <AssistantView
              documents={documents}
              telemetryDatasets={telemetryDatasets}
              activeConversation={activeConversation}
              settings={settings}
              pendingPrompt={pendingAssistantPrompt}
              onConsumePendingPrompt={() => setPendingAssistantPrompt(null)}
              onConversationUpdated={(updated) => {
                setActiveConversation(updated);
                refreshWorkspace();
              }}
              onNewConversation={() => setActiveConversation(null)}
              onPreviewCitation={handlePreviewCitation}
            />
          )}

          {activeNav === 'knowledge' && (
            <KnowledgeHubView
              documents={documents}
              knowledgeGraph={knowledgeGraph}
              pidExtractions={pidExtractions}
              loading={loadingWorkspace}
              onDocumentsChanged={refreshWorkspace}
              onPreviewDocument={(docId, page) => {
                setPreviewDocId(docId);
                setPreviewPage(page ?? 1);
                setPreviewChunkId(undefined);
              }}
            />
          )}

          {activeNav === 'analysis' && (
            <AnalysisView
              documents={documents}
              telemetryDatasets={telemetryDatasets}
              analyses={analyses}
              activeAnalysis={activeAnalysis}
              onAnalysisCreated={(created) => {
                setActiveAnalysis(created);
                refreshWorkspace();
              }}
              onSelectAnalysis={setActiveAnalysis}
              onTelemetryChanged={refreshWorkspace}
              onPreviewCitation={handlePreviewCitation}
              onEquipmentContextChange={setViewedEquipment}
              onAskMrPalapa={(prompt) => {
                setPendingAssistantPrompt(prompt);
                setActiveNav('assistant');
              }}
            />
          )}

          {activeNav === 'history' && (
            <HistoryView
              conversations={conversations}
              analyses={analyses}
              loading={loadingWorkspace}
              onOpenConversation={handleOpenConversation}
              onOpenAnalysis={handleOpenAnalysis}
              onHistoryChanged={refreshWorkspace}
            />
          )}
        </main>
      </div>

      {/* Document Page & Chunk Preview Modal */}
      <DocumentPreviewModal
        documentId={previewDocId}
        initialPage={previewPage}
        initialChunkId={previewChunkId}
        onClose={() => {
          setPreviewDocId(null);
          setPreviewChunkId(undefined);
        }}
      />

      {/* Preferences & Storage Disclosure Modal */}
      <WorkspacePreferencesModal
        open={preferencesOpen}
        settings={settings}
        users={users}
        onClose={() => setPreferencesOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onWorkspaceReset={() => {
          setActiveConversation(null);
          setActiveAnalysis(null);
          refreshWorkspace();
        }}
      />

      {/* Mr. Palapa Interactive AI Companion */}
      <MrPalapaAssistance
        documents={documents}
        activeConversation={activeConversation}
        settings={settings}
        activeNav={activeNav}
        activeEquipmentContext={
          activeNav === 'analysis'
            ? viewedEquipment ??
              (activeAnalysis
                ? {
                    equipmentTag: activeAnalysis.input.equipmentTag,
                    equipmentCategory: activeAnalysis.input.equipmentCategory,
                    problemCategory: activeAnalysis.input.problemCategory,
                    reportedSymptoms: activeAnalysis.input.reportedSymptoms,
                    source: 'report',
                  }
                : null)
            : null
        }
        onUpdateSettings={handleUpdateSettings}
        onConversationUpdated={(updated) => {
          setActiveConversation(updated);
          refreshWorkspace();
        }}
        onNavigate={handleNavigate}
        onPreviewCitation={handlePreviewCitation}
      />
    </div>
  );
}
